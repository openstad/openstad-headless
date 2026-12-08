/**
 * The openstad-auth Module contains routes and logic for authenticating users with the openstad API
 * and if valid fetches the user data
 */

const Url = require('url');
const expressSession = require('express-session');
const { exchangeLoginCode } = require('@openstad-headless/lib/login-code');
const { loginTokenForProject } = require('./lib/login-token');
const { markLogoutForWidgets } = require('./lib/logout-signal');
const { revokeLogin } = require('./lib/revoke-login');

function removeURLParameter(url, parameter) {
  // prefer to use l.search if you have a location/link object
  const urlparts = url.split('?');
  if (urlparts.length >= 2) {
    const prefix = encodeURIComponent(parameter) + '=';
    const pars = urlparts[1].split(/[&;]/g);

    // reverse iteration as may be destructive
    for (let i = pars.length; i-- > 0;) {
      // idiom for string.startsWith
      if (pars[i].lastIndexOf(prefix, 0) !== -1) {
        pars.splice(i, 1);
      }
    }

    return urlparts[0] + (pars.length > 0 ? '?' + pars.join('&') : '');
  }
  return url;
}

module.exports = {
  middleware(self) {
    return {
      async enrich(req, res, next) {
        const projectId = req.project.id;
        const encodedUrl = encodeURIComponent(
          `${req.protocol}://${req.hostname}${req.url}`.replace(/'/g, '%27')
        );
        req.data.global.logoutUrl = `${process.env.API_URL}/auth/project/${projectId}/logout?useAuth=default&redirectUri=${encodedUrl}/api/v1/openstad-auth/logout`;
        return next();
      },
      async authenticate(req, res, next) {
        if (!req.session) {
          return next();
        }

        if (req.query.openstadlogout) {
          // Redirect instead of rendering: req.user (Apostrophe admin) is
          // already deserialized for this request, and rendering with a
          // destroyed session crashes settings.getBrowserData
          let target = removeURLParameter(req.url, 'openstadlogout');
          // Guard against open redirect: only allow local paths,
          // reject protocol-relative (//host) and backslash (/\host) forms
          if (!/^\/(?![/\\])/.test(target)) {
            target = '/';
          }
          markLogoutForWidgets(res, {
            secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
          });
          await revokeLogin({
            apiUrl: process.env.API_URL_INTERNAL || process.env.API_URL,
            projectId: req.project?.id,
            jwt: req.session.openstadLoginToken,
          });
          return req.session.destroy(() => {
            res.redirect(target);
          });
        }

        const thisHost = req.headers['x-forwarded-host'] || req.get('host');
        const protocol = req.headers['x-forwarded-proto'] || req.protocol;
        const fullUrl = protocol + '://' + thisHost + req.originalUrl;
        const parsedUrl = Url.parse(fullUrl, true);

        // add apostrophes permissions function to the data object so we can check it in the templates
        req.data.userCan = function (permission) {
          return self.apos.permissions.can(req, permission);
        };

        const loginToken = loginTokenForProject(req.query, req.project?.id);
        if (loginToken) {
          const thisHost = req.headers['x-forwarded-host'] || req.get('host');
          const protocol = req.headers['x-forwarded-proto'] || req.protocol;
          const fullUrl = protocol + '://' + thisHost + req.originalUrl;
          const parsedUrl = Url.parse(fullUrl, true);
          const fullUrlPath = parsedUrl.path;

          let returnTo =
            req.session && req.session.returnTo
              ? req.session.returnTo
              : removeURLParameter(
                  removeURLParameter(fullUrlPath, 'openstadlogintoken'),
                  'openstadprojectid'
                );

          returnTo = Url.parse(returnTo, true);
          returnTo = returnTo.path;
          if (loginToken.kind === 'code') {
            const result = await exchangeLoginCode({
              apiUrl: process.env.API_URL_INTERNAL || process.env.API_URL,
              projectId: req.project.id,
              code: loginToken.value,
            });
            if (result.ok) {
              // issue a fresh session id so a pre-set (fixated) id never
              // becomes an authenticated session
              await new Promise((resolve, reject) =>
                req.session.regenerate((err) => (err ? reject(err) : resolve()))
              );
              req.session.openstadLoginToken = result.jwt;
              req.session.openStadlastJWTCheck = 0;
              console.log(
                `[${new Date().toISOString()}][cms-auth] login code exchanged: projectId=${req.project.id}`
              );
            } else {
              console.log(
                `[${new Date().toISOString()}][cms-auth] login code refused, keeping the session: projectId=${req.project.id} reason=${result.reason}`
              );
            }
          } else {
            console.log(
              `[${new Date().toISOString()}][cms-auth] login token ignored, not a login code: projectId=${req.project?.id}`
            );
          }
          req.session.returnTo = null;

          if (req.sitePrefix && returnTo.startsWith(`/${req.sitePrefix}`)) {
            const originalReturnTo = returnTo;
            returnTo = returnTo.replace(`/${req.sitePrefix}`, '');
            console.log(
              `[${new Date().toISOString()}][cms-auth] sitePrefix stripped: "${originalReturnTo}" -> "${returnTo}"`
            );
          }

          // Guard against open redirect: url.parse keeps a leading // (and the
          // sitePrefix strip can create one), which browsers read as another host
          if (!/^\/(?![/\\])/.test(returnTo)) {
            returnTo = '/';
          }

          console.log(
            `[${new Date().toISOString()}][cms-auth] login token received, redirecting to: ${returnTo}`
          );
          req.session.save(() => {
            res.redirect(returnTo);
          });
        } else {
          const jwt = req.session.openstadLoginToken;
          const apiUrl = process.env.API_URL_INTERNAL || process.env.API_URL;

          if (!jwt) {
            return next();
          } else {
            const projectId = req.project.id;
            const url = projectId
              ? `${apiUrl}/auth/project/${projectId}/me`
              : `${apiUrl}/auth/me`;

            const setUserData = function (req, next) {
              const requiredRoles = ['member', 'moderator', 'admin', 'editor'];
              const user = req.session.openstadUser;
              req.data.loggedIn =
                user && user.role && requiredRoles.includes(user.role);
              req.data.openstadUser = user;
              req.data.isAdmin = user.role === 'admin'; // user;
              req.data.isEditor = user.role === 'editor'; // user;
              req.data.isModerator = user.role === 'moderator'; // user;
              req.data.jwt = jwt;
              req.data.globalOpenStadUser = {
                id: user.id,
                role: user.role,
                jwt,
                projectId,
              };

              if (
                req.data.isAdmin ||
                req.data.isEditor ||
                req.data.isModerator
              ) {
                req.data.hasModeratorRights = true;
              }

              req.session.save(() => {
                return next();
              });
            };

            const THIRTY_SECONDS = 30 * 1000;
            const GRACE_MS = 5 * 60 * 1000;
            const date = new Date().getTime();
            const dateToCheck = req.session.openStadlastJWTCheck
              ? new Date(req.session.openStadlastJWTCheck)
              : new Date().getTime() - THIRTY_SECONDS - 1;

            // apostropheCMS does a lot calls on page load
            // if user is a CMS user and last apicheck was within one minute ago don't repeat
            if (
              req.user &&
              req.session.openstadUser &&
              date - dateToCheck < THIRTY_SECONDS
            ) {
              setUserData(req, next);
            } else {
              let user;
              try {
                let response = await fetch(url, {
                  headers: {
                    Accept: 'application/json',
                    Authorization: `Bearer ${jwt}`,
                    'Cache-Control': 'no-cache',
                  },
                });
                if (response.status === 429 || response.status >= 500) {
                  throw new Error(`API responded with ${response.status}`);
                } else if (!response.ok) {
                  // Any other 4xx: token rejected, handled below as a logout
                  user = {};
                } else {
                  user = await response.json();
                }
              } catch (err) {
                // Transient failure (5xx, 429, network): keep the session and
                // retry on the next request. Destroying it here logs the user
                // out of the CMS over an API hiccup. The cached user is only
                // trusted for a short grace window after the last good check.
                console.log(
                  `[${new Date().toISOString()}][cms-auth] user validation failed, keeping session: projectId=${req.project?.id} error=${err?.message}`
                );
                const withinGrace =
                  date - (req.session.openStadlastJWTCheck || 0) < GRACE_MS;
                return req.session.openstadUser && withinGrace
                  ? setUserData(req, next)
                  : next();
              }

              if (user && Object.keys(user).length > 0 && user.id) {
                req.session.openstadUser = user;
                req.session.openStadlastJWTCheck = new Date().getTime();
                console.log(
                  `[${new Date().toISOString()}][cms-auth] user authenticated: userId=${user.id} role=${user.role} projectId=${req.project?.id}`
                );

                req.session.save(() => {
                  setUserData(req, next);
                });
              } else {
                console.log(
                  `[${new Date().toISOString()}][cms-auth] invalid user data from API, destroying session: projectId=${req.project?.id}`
                );
                req.session.destroy(() => {
                  res.redirect('/');
                });
              }
            }
          }
        }
      },
      /**
       * Authenticated users are automatically logged into the CMS
       *
       * @param {*} req
       * @param {*} res
       * @param {*} next
       * @returns
       */
      async aposAuthenticate(req, res, next) {
        // only login users into ApostropheCMS that are admin or editor
        if (!req.data.isAdmin && !req.data.isEditor) {
          return next();
        }

        const groupName = req.data.isAdmin
          ? 'admin'
          : req.data.isEditor
            ? 'editor'
            : false;

        // openstad user is the object authenticated by the openstad system
        //
        const user = req.data.openstadUser;

        // this is a hack to allow admin to login with a unique code without email, since email is expected by apostropheCMS
        const email = user.email ? user.email : user.id + '@openstad.org';

        // if logged in to aposthrophecms, move on
        if (req.user && req.user.email === email) {
          return next();
        }

        if (self.apos && self.apos.user) {
          let aposUser;

          try {
            aposUser = await self.apos.user
              .find(req, { email: email })
              .permission(false)
              .toObject();
          } catch (e) {
            return next(e);
          }

          /// Call `self.apos.tasks.getReq()` to get a `req` object with
          // unlimited admin permissions.
          const taskReq = self.apos.task.getReq();

          const username = user.id ? 'openstad_org_' + user.id : user.id;
          const firstName = user.firstName
            ? user.firstName
            : 'first_name_' + user.id;
          const lastName = user.lastName
            ? user.lastName
            : 'last_name_' + user.id;

          // define user object
          const userData = {
            username: username, // easy way to keep the username unique is using the email, wont be used anyway
            title: email,
            firstName: firstName,
            lastName: lastName,
            email: email,
            role: groupName,
            type: '@apostrophecms/user',
          };

          // In case user relogs in the data gets updated
          // one downside, if the user's admin or editor rights are revoked,
          // this will only go into effect after logging out
          try {
            if (aposUser) {
              // Merge into the existing doc: update() replaces the whole
              // document. Never send a password on update: Apostrophe sets
              // loginInvalidBefore on every password change, which logs the
              // user out of all their other sessions.
              Object.assign(aposUser, userData);
              await self.apos.user.update(taskReq, aposUser);
            } else {
              // Apostrophe generates a random password on insert when none
              // is given; it is never used for login
              aposUser = await self.apos.user.insert(taskReq, userData);
            }
          } catch (e) {
            console.log(
              `[${new Date().toISOString()}][cms-auth] apostrophe user save error: ${e?.message}`
            );
            return next(e);
          }

          // session data gets cleared in the login; backup openstad values
          let bak = {
            openstadUser: req.session.openstadUser,
            openstadLoginToken: req.session.openstadLoginToken,
            openStadlastJWTCheck: req.session.openStadlastJWTCheck,
          };

          try {
            await req.login(aposUser, () => {
              req.session.openstadUser = bak.openstadUser;
              req.session.openstadLoginToken = bak.openstadLoginToken;
              req.session.openStadlastJWTCheck = bak.openStadlastJWTCheck;
              res.redirect(req.url);
            });
          } catch (e) {
            console.log(
              `[${new Date().toISOString()}][cms-auth] apostrophe login error: ${e?.message}`
            );
            return next(e);
          }
        }
      },
    };
  },
  routes(self) {
    return {
      get: {
        // GET /api/v1/openstad-auth/logout
        async logout(req, res) {
          // If there is no session we can redirect back safely
          if (!req.session) {
            return res.redirect('/');
          }
          req.session.openStadlastJWTCheck = 0;
          req.session.save(() => {
            return res.redirect('/');
          });
        },
      },
    };
  },
};
