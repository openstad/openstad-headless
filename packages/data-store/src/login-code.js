const LOGIN_CODE_PATTERN = /^olc1_([1-9][0-9]{0,9})_[A-Za-z0-9_-]{43}$/;
const EXCHANGES_KEY = '__openstadLoginCodeExchangesV1';
const RETRY_STATUSES = [404, 502, 503];
const RETRY_DELAY_MS = 500;
const ATTEMPT_TIMEOUT_MS = 15000;

export function loginCodeProjectId(value) {
  if (typeof value !== 'string') return null;
  const match = LOGIN_CODE_PATTERN.exec(value);
  return match ? match[1] : null;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestExchange({
  apiUrl,
  projectId,
  code,
  retryDelayMs,
  timeoutMs,
}) {
  const attempt = () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(`${apiUrl}/auth/project/${projectId}/login-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
      credentials: 'omit',
      signal: controller.signal,
    })
      .catch(() => null)
      .finally(() => clearTimeout(timer));
  };
  const isUnavailable = (response) =>
    !response || RETRY_STATUSES.includes(response.status);

  let response = await attempt();
  if (isUnavailable(response)) {
    await delay(retryDelayMs);
    response = await attempt();
  }
  if (!response || !response.ok) {
    console.log(
      `[osc-auth] login code not accepted: projectId=${projectId} status=${response ? response.status : 'network error'}`
    );
    return null;
  }

  let body;
  try {
    body = await response.json();
  } catch (err) {
    body = null;
  }
  if (!body || typeof body.jwt !== 'string' || !body.jwt) {
    console.log(
      `[osc-auth] login code exchange returned no login: projectId=${projectId}`
    );
    return null;
  }
  return { jwt: body.jwt, expireOnClose: body.expireOnClose === true };
}

export function exchangeLoginCode({
  apiUrl,
  projectId,
  code,
  win = window,
  retryDelayMs = RETRY_DELAY_MS,
  timeoutMs = ATTEMPT_TIMEOUT_MS,
}) {
  const exchanges = win[EXCHANGES_KEY] || (win[EXCHANGES_KEY] = {});
  const key = `${projectId}:${code}`;
  if (!exchanges[key]) {
    exchanges[key] = requestExchange({
      apiUrl,
      projectId,
      code,
      retryDelayMs,
      timeoutMs,
    });
  }
  return exchanges[key];
}

export function stripLoginTokenFromUrl({ token, location, history }) {
  const url = new URL(location.href);
  if (url.searchParams.get('openstadlogintoken') !== token) return;
  url.searchParams.delete('openstadlogintoken');
  url.searchParams.delete('openstadprojectid');
  history.replaceState(
    history.state,
    '',
    `${url.pathname}${url.search}${url.hash}`
  );
}
