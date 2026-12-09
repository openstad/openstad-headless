import { useEffect } from 'react';
import useSWR, { mutate } from 'swr';

import {
  clearLogoutSignalCookie,
  getKnownIdentities,
  hasActiveSessionCookie,
  hasLogoutSignalCookie,
  notifyAuthChange,
  onAuthChange,
} from '../../../lib/auth-broker';
import { LocalStorage } from '../../../lib/local-storage';
import {
  exchangeLoginCode,
  loginCodeProjectId,
  stripLoginTokenFromUrl,
} from '../login-code';

const REVOKE_LOGINS_TIMEOUT_MS = 3000;

const projectsWithStoredLogin = new Set();

function markStoredLogin(projectId) {
  projectsWithStoredLogin.add(String(projectId));
}

function setActiveCookie() {
  document.cookie =
    'openstad_active=1; path=/; SameSite=Lax' +
    (location.protocol === 'https:' ? '; Secure' : '');
}

function activateExpireOnClose(storage) {
  storage.set('expireOnClose', true);
  setActiveCookie();
}

export function removeExpireOnCloseFromUrl(href) {
  const url = new URL(href);
  if (!url.searchParams.has('expireOnClose')) return href;
  url.searchParams.delete('expireOnClose');
  return url.toString();
}

export function consumeLoginTokenFromUrl({ search, projectId }) {
  const params = new URLSearchParams(search);
  const tokenProjectId = params.get('openstadprojectid');
  const token = params.get('openstadlogintoken');
  const codeProjectId = loginCodeProjectId(token);
  const forThisProject =
    !!token &&
    (!tokenProjectId || tokenProjectId === String(projectId)) &&
    (!codeProjectId || codeProjectId === String(projectId));
  if (!forThisProject) {
    return { code: null, ignored: false, search };
  }
  params.delete('openstadlogintoken');
  params.delete('openstadprojectid');
  const query = params.toString();
  return {
    code: codeProjectId ? token : null,
    ignored: !codeProjectId,
    search: query ? `?${query}` : '',
  };
}

export function pickInitialUser({ globalUser, propsUser, projectId }) {
  const globalUserIsForThisProject =
    globalUser &&
    (!globalUser.projectId ||
      String(globalUser.projectId) === String(projectId));
  return (globalUserIsForThisProject ? globalUser : null) || propsUser || {};
}

const scheduledRefreshes = new Set();

export function refreshCurrentUser(projectId) {
  const key = String(projectId);
  if (scheduledRefreshes.has(key)) return;
  scheduledRefreshes.add(key);
  queueMicrotask(() => {
    scheduledRefreshes.delete(key);
    mutate({ type: 'current-user', projectId });
  });
}

export function refreshCurrentUserOnAuthChange(projectId) {
  return (projectIds) => {
    if (projectIds && !projectIds.includes(String(projectId))) return;
    refreshCurrentUser(projectId);
  };
}

export function revokeKnownLogins({
  apiUrl,
  timeoutMs = REVOKE_LOGINS_TIMEOUT_MS,
}) {
  const revocations = getKnownIdentities({ apiUrl }).map(({ projectId, jwt }) =>
    fetch(`${apiUrl}/auth/project/${projectId}/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}` },
      keepalive: true,
    })
  );
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  return Promise.race([Promise.allSettled(revocations), timeout]).finally(() =>
    clearTimeout(timer)
  );
}

export function applyJwt({ storage, api, projectId, jwt }) {
  storage.set('openStadUser', { jwt, apiUrl: api.apiUrl });
  markStoredLogin(projectId);
  api.currentUserJWT = jwt;
  refreshCurrentUser(projectId);
  notifyAuthChange([String(projectId)]);
}

export default function useCurrentUser(props) {
  let self = this;

  const projectId = props.projectId;
  const multiProjectLogin =
    props.multiProjectLogin ?? props.api?.multiProjectLogin;

  const { data, error, isLoading } = useSWR(
    { type: 'current-user', projectId: self.projectId },
    getCurrentUser
  );

  useEffect(() => {
    if (!multiProjectLogin) return undefined;
    return onAuthChange(refreshCurrentUserOnAuthChange(self.projectId));
  }, [self.projectId, multiProjectLogin]);

  async function getCurrentUser() {
    if (self.projectId === undefined || self.projectId === null) return {};

    const storage = new LocalStorage(props);

    const params = new URLSearchParams(window.location.search);

    const loginInUrl = consumeLoginTokenFromUrl({
      search: window.location.search,
      projectId,
    });
    if (loginInUrl.ignored) {
      window.history.replaceState(
        window.history.state,
        '',
        `${window.location.pathname}${loginInUrl.search}${window.location.hash}`
      );
      console.log(
        '[osc-auth] login token in the url ignored, not a login code'
      );
    }
    const freshLoginInUrl = !!loginInUrl.code;
    const logoutSignalCookie = multiProjectLogin && hasLogoutSignalCookie();
    if (logoutSignalCookie && freshLoginInUrl) {
      clearLogoutSignalCookie();
      storage.destroy();
    }
    const logoutSignalledByCms = logoutSignalCookie && !freshLoginInUrl;
    if (params.has('openstadlogout') || logoutSignalledByCms) {
      console.log('[osc-auth] logout detected, clearing session');
      if (multiProjectLogin) {
        storage.destroy();
      } else {
        storage.remove('cmsUser');
        storage.remove('openStadUser');
        storage.remove('expireOnClose');
      }
      if (logoutSignalledByCms) clearLogoutSignalCookie();

      let url = window.location.href;
      url = url.replace(new RegExp(`[?&]openstadlogout=true`), '');
      history.replaceState(null, '', url);
      self.currentUser = null;
      return {};
    }

    if (storage.get('expireOnClose') && !hasActiveSessionCookie()) {
      storage.remove('cmsUser');
      storage.remove('openStadUser');
      storage.remove('expireOnClose');
      if (!freshLoginInUrl) {
        self.currentUser = null;
        return {};
      }
    }

    // get user from props
    let initialUser = {};
    try {
      initialUser = pickInitialUser({
        globalUser: globalOpenStadUser,
        propsUser: props.openStadUser,
        projectId,
      });
    } catch (err) {}

    if (params.has('expireOnClose')) {
      activateExpireOnClose(storage);
      history.replaceState(
        null,
        '',
        removeExpireOnCloseFromUrl(window.location.href)
      );
    }

    let jwt;
    let jwtFromUrl = null;
    if (loginInUrl.code) {
      const exchanged = await exchangeLoginCode({
        apiUrl: self.api.apiUrl,
        projectId,
        code: loginInUrl.code,
      });
      stripLoginTokenFromUrl({
        token: loginInUrl.code,
        location: window.location,
        history: window.history,
      });
      if (exchanged) {
        jwtFromUrl = exchanged.jwt;
        storage.set('openStadUser', { jwt: exchanged.jwt });
        markStoredLogin(projectId);
        if (exchanged.expireOnClose) {
          activateExpireOnClose(storage);
        }
        console.log('[osc-auth] login code exchanged');
      } else {
        console.log('[osc-auth] login code not exchanged');
      }
    }
    if (jwtFromUrl) {
      jwt = jwtFromUrl;
    }

    let cmsUser = {};
    try {
      cmsUser = globalCmsUser || props.cmsUser || {};
    } catch (err) {}

    // get cmsUser from session data - this is a fix for badly written cms logouts
    let sessionCmsUser = storage.get('cmsUser') || {};
    if (sessionCmsUser && cmsUser) {
      // compare with current cmsUser
      if (sessionCmsUser.access_token != cmsUser.access_token) {
        // delete exising session cache
        storage.remove('cmsUser');
        storage.remove('openStadUser');
      }
    }
    storage.set('cmsUser', cmsUser);

    // get openStad user from session data
    let sessionUser = storage.get('openStadUser') || {};

    // or use existing jwt
    if (!jwt && sessionUser.jwt) {
      jwt = sessionUser.jwt;
    }
    // A real login rendered by the cms beats a stored anonymous account (left by commenting or liking
    // without logging in); otherwise logging in afterwards would leave the visitor anonymous.
    if (
      jwt &&
      jwt === sessionUser.jwt &&
      sessionUser.role === 'anonymous' &&
      initialUser.jwt &&
      initialUser.jwt !== jwt
    ) {
      console.log(
        '[osc-auth] login from the cms replaces the anonymous account'
      );
      jwt = initialUser.jwt;
      storage.set('openStadUser', { jwt });
    }
    const jwtIsStored = !!jwt && jwt === sessionUser.jwt && jwt !== jwtFromUrl;
    if (jwtIsStored) {
      markStoredLogin(projectId);
    }
    const storedLoginWasRemoved =
      !jwt &&
      multiProjectLogin &&
      projectsWithStoredLogin.has(String(projectId));
    if (!jwt && initialUser.jwt && !storedLoginWasRemoved) {
      jwt = initialUser.jwt;
    }

    // or get jwt for cmsUser
    if (!jwt && cmsUser && cmsUser.access_token && cmsUser.iss) {
      const result = await self.api.user.connectUser({
        projectId: self.projectId,
        cmsUser,
      });
      jwt = result.jwt;
      if (result.expireOnClose) {
        activateExpireOnClose(storage);
      }
    }

    // fetch me for this jwt
    if (jwt) {
      self.api.currentUserJWT = jwt; // use current user in subsequent requests

      // refresh already fetched data, now with the current user
      self.refresh();

      try {
        let openStadUser = await self.api.user.fetchMe({
          projectId: self.projectId,
        });

        if (!openStadUser?.id) {
          console.log('[osc-auth] token not accepted, continuing anonymous');
          storage.remove('openStadUser');
          return {};
        }

        if (
          multiProjectLogin &&
          jwtIsStored &&
          storage.get('openStadUser')?.jwt !== jwt
        ) {
          console.log(
            '[osc-auth] token removed while fetching the user, continuing anonymous'
          );
          return {};
        }

        console.log(
          `[osc-auth] user authenticated: userId=${openStadUser?.id} role=${openStadUser?.role}`
        );
        storage.set('openStadUser', {
          ...openStadUser,
          jwt,
          apiUrl: self.api.apiUrl,
        });
        markStoredLogin(projectId);
        if (openStadUser && openStadUser.expireOnClose) {
          activateExpireOnClose(storage);
        }
        return openStadUser;
      } catch (err) {
        console.log(`[osc-auth] user fetch failed: ${err?.message}`);
        storage.remove('openStadUser');
        return {};
      }
    } else {
      return {};
    }
  }

  // add functionality
  if (data) {
    data.logout = async function (params) {
      const storage = new LocalStorage(props);
      if (multiProjectLogin) {
        await revokeKnownLogins({ apiUrl: self.api.apiUrl });
      }
      storage.destroy();
      self.api.user.logout(params);
    };
  }

  return {
    data,
    setUser: () => console.log('setUser not (yet) implemented'),
    error,
    isLoading,
  };
}
