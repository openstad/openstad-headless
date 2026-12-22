import { getIronSession } from 'iron-session';
import type { NextApiRequest, NextApiResponse } from 'next';
import { type NextRequest, NextResponse } from 'next/server';

import hasRole from './lib/hasRole';
import { resolveLoginHandoff } from './lib/login-handoff';
import { canOpenPage } from './lib/page-access';
import { Role } from './lib/roles';
import { queryWithoutLoginParams } from './lib/strip-login-params';

interface OpenstadProfile extends Record<string, any> {
  id: number;
  role: Role;
  name: string | undefined;
  email: string | undefined;
  phoneNumber: string | undefined;
  hashedPhoneNumber: string | undefined;
  phoneNumberConfirmed: string | boolean | undefined;
  streetName: string | undefined;
  houseNumber: string | undefined;
  suffix: string | undefined;
  postcode: string | undefined;
  city: string | undefined;
  scope: string | undefined;
}

type userType = {
  id: number;
  name: string | undefined;
  role: Role;
  jwt: string;
};

interface SessionData {
  [key: string]: string | number | userType | undefined;
  user?: userType;
  adminUser?: userType;
}

const sessionOptions = {
  password: process.env.COOKIE_SECRET as string,
  cookieName: 'openstad-session',
  // By setting ttl to 0 iron-session will create a cookie with the maximum age
  // Where the cookie will expire 60 seconds before the session does.
  // Source: https://github.com/vvo/iron-session?tab=readme-ov-file#examples
  ttl: 0,
  cookieOptions: {
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  },
};

async function getSession(
  req: NextRequest | NextApiRequest,
  res: NextResponse | NextApiResponse
) {
  const session = await getIronSession<SessionData>(req, res, sessionOptions);
  return session;
}

async function authMiddleware(req: NextRequest, res: NextResponse) {
  const loadSessionUser = async (projectId: number, jwt: string) => {
    const url = `${process.env.API_URL_INTERNAL || process.env.API_URL}/auth/project/${projectId}/me`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    if (!response.ok) throw new Error('TokenValidationFailed');

    const result: OpenstadProfile = await response.json();
    if (!result.id) throw new Error('NoUser');

    return result;
  };

  // projectId
  let targetProjectId = 1;
  let match = req.nextUrl.pathname.match(/^\/projects\/(\d+)/);
  if (match) targetProjectId = parseInt(match[1]);
  match = req.nextUrl.pathname.match(
    /^\/api\/openstad\/(?:api|auth|stats)\/project\/(\d+)/
  );
  if (match) targetProjectId = parseInt(match[1]);

  // session
  const session = await getSession(req, res);
  let jwt = session['project-1'];

  // store login token
  const searchParams = req.nextUrl?.searchParams;
  let openstadlogintoken = searchParams.get('openstadlogintoken');
  if (openstadlogintoken) {
    const handoff = await resolveLoginHandoff({
      value: openstadlogintoken,
      apiUrl: `${process.env.API_URL_INTERNAL || process.env.API_URL}`,
    });
    if (!handoff.ok) {
      console.log(
        `[${new Date().toISOString()}][admin-auth] login code refused: projectId=${targetProjectId} reason=${handoff.reason}`
      );
      return NextResponse.redirect(`${process.env.URL}/`, {
        headers: res.headers,
      });
    }
    jwt = handoff.jwt;
    session[`project-${targetProjectId}`] = jwt;
    session['project-1'] = jwt;
    await session.save();
    let path = req.nextUrl.pathname;
    if (path == '' || path == '/') path = '/projects';
    const query = queryWithoutLoginParams(searchParams);
    let newUrl = `${process.env.URL}${path}${query}`;
    console.log(
      `[${new Date().toISOString()}][admin-auth] login code received: projectId=${targetProjectId} redirect=${path}`
    );
    return NextResponse.redirect(newUrl, { headers: res.headers });
  }

  if (!req.nextUrl.pathname.startsWith('/_')) {
    // not on internal urls

    let forceNewLogin = false;

    // check login token — validate against project 1 (admin project)
    // because admin rights are granted via project 1, not per target project
    if (jwt) {
      try {
        const result = await loadSessionUser(1, jwt as string);
        if (
          !(
            req.nextUrl.pathname.match(/^\/(?:projects)?\/?$/) &&
            hasRole(result, 'member')
          ) && // project overview is available for members; anything else requires
          result.role != 'superuser' &&
          result.role != 'admin' &&
          result.role != 'editor'
        ) {
          forceNewLogin = true;
          throw 'no user';
        }
        session.user = {
          id: result.id,
          name: result.name,
          role: result.role,
          jwt: jwt as string,
        };
        console.log(
          `[${new Date().toISOString()}][admin-auth] user authenticated: userId=${result.id} role=${result.role}`
        );
      } catch (err) {
        if (!forceNewLogin && typeof jwt === 'string' && jwt.includes('.')) {
          try {
            const payload = JSON.parse(
              Buffer.from(jwt.split('.')[1], 'base64').toString()
            );
            if (
              typeof payload.exp === 'number' &&
              payload.exp * 1000 < Date.now()
            ) {
              forceNewLogin = true;
            }
          } catch (e) {}
        }
        console.log(
          `[${new Date().toISOString()}][admin-auth] user validation failed: projectId=${targetProjectId} forceNewLogin=${forceNewLogin}`
        );
        jwt = '';
        session.user = undefined;
      }

      const adminJwt = session['project-1'];
      if (adminJwt) {
        try {
          const adminResult = session.user
            ? {
                id: session.user.id,
                name: session.user.name,
                role: session.user.role,
              }
            : await loadSessionUser(1, adminJwt as string);

          session.adminUser = {
            id: adminResult.id,
            name: adminResult.name,
            role: adminResult.role,
            jwt: adminJwt as string,
          };
        } catch (err) {
          session.adminUser = undefined;
        }
      } else {
        session.adminUser = undefined;
      }

      await session.save();

      if (
        jwt &&
        session.user &&
        !req.nextUrl.pathname.startsWith('/api/') &&
        !(await canOpenPage(req.nextUrl.pathname, session.user, (projectId) =>
          loadSessionUser(projectId, jwt as string)
        ))
      ) {
        return NextResponse.redirect(`${process.env.URL}/projects`, {
          headers: res.headers,
        });
      }
    }

    // login if token not found — always login via project 1 (admin project)
    if (!jwt && !req.nextUrl.pathname.startsWith('/api/openstad')) {
      // api routes require user but will nog login
      return signIn(req, res, 1, forceNewLogin);
    }
  }

  if (!jwt && req.nextUrl.pathname.startsWith('/api/openstad')) {
    return NextResponse.json(
      {
        status: 401,
        message:
          'Je bent niet meer ingelogd. Ververs de pagina om opnieuw in te loggen.',
      },
      { status: 401 }
    );
  }

  // api requests: add jwt
  if (jwt && req.nextUrl.pathname.startsWith('/api/openstad')) {
    const rewrittenUrl = buildUpstreamUrl(
      process.env.API_URL_INTERNAL || process.env.API_URL,
      '/api/openstad',
      req.nextUrl.pathname,
      queryWithoutLoginParams(searchParams)
    );
    if (!rewrittenUrl) return invalidProxyPath();
    return NextResponse.rewrite(rewrittenUrl, {
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
    });
  }

  // email assets requests: add jwt
  if (jwt && req.nextUrl.pathname.startsWith('/email-assets')) {
    const rewrittenUrl = buildUpstreamUrl(
      process.env.EMAIL_ASSETS_URL,
      '/email-assets',
      req.nextUrl.pathname,
      queryWithoutLoginParams(searchParams)
    );
    if (!rewrittenUrl) return invalidProxyPath();
    return NextResponse.rewrite(rewrittenUrl, {
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
    });
  }

  return res;
}

function invalidProxyPath() {
  return NextResponse.json(
    { status: 400, message: 'Invalid proxy path.' },
    { status: 400 }
  );
}

/**
 * Builds the upstream URL for a proxied path against the configured base URL.
 * Returns null when the path does not continue after the prefix at a segment
 * boundary or when the result would leave the configured origin.
 */
export function buildUpstreamUrl(
  baseUrl: string | undefined,
  prefix: string,
  pathname: string,
  query: string
): string | null {
  if (!baseUrl || !pathname.startsWith(prefix)) return null;
  const rest = pathname.slice(prefix.length);
  if (rest !== '' && !rest.startsWith('/')) return null;
  try {
    const base = new URL(baseUrl);
    const target = new URL(
      `${base.pathname.replace(/\/$/, '')}${rest}${query}`,
      base.origin
    );
    return target.origin === base.origin ? target.toString() : null;
  } catch (e) {
    return null;
  }
}

async function signIn(
  req: NextRequest,
  res: NextResponse,
  projectId: number = 1,
  forceNewLogin?: boolean
) {
  if (forceNewLogin) {
    const session = await getSession(req, res);
    delete session[`project-${projectId}`];
    session.user = undefined;

    if (projectId === 1) {
      delete session['project-1'];
      session.adminUser = undefined;
    }

    await session.save();
  }
  let path = req.nextUrl.pathname.replace('/api/openstad', '');
  if (path == '/') path = '/projects';
  let redirectUri = `${process.env.URL}${path}?openstadlogintoken=[[jwt]]`;
  let loginUrl = `${
    process.env.API_URL
  }/auth/project/${projectId}/login?useAuth=default&redirectUri=${redirectUri}${
    forceNewLogin ? '&forceNewLogin=1' : ''
  }`;
  return NextResponse.redirect(loginUrl, { headers: res.headers });
}

function clientSignIn() {
  let loginUrl = `/signin`;
  document.location.href = loginUrl;
}

type SessionUserType = {
  id?: number;
  name?: string;
  role?: string;
  jwt?: string;
  adminId?: number;
  adminName?: string;
  adminRole?: string;
};

async function fetchSessionUser() {
  try {
    let response = await fetch('/api/current-user', {
      headers: { 'Content-type': 'application/json' },
    });
    if (!response.ok) {
      throw new Error('Fetch failed');
    }
    let result = await response.json();
    return {
      id: result.id,
      name: result.name,
      role: result.role,
      jwt: result.jwt,
      adminId: result.adminId,
      adminName: result.adminName,
      adminRole: result.adminRole,
    };
  } catch (err) {
    console.log(err);
    return {};
  }
}

export {
  authMiddleware,
  getSession,
  sessionOptions,
  signIn,
  clientSignIn,
  fetchSessionUser,
  type SessionUserType,
};
