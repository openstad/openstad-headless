const LOGIN_CODE_PATTERN = /^olc1_([1-9][0-9]{0,9})_[A-Za-z0-9_-]{43}$/;
const RETRY_STATUSES = [404, 502, 503];
const DEFAULT_RETRY_DELAY_MS = 500;
const DEFAULT_TIMEOUT_MS = 15000;

const parseLoginCode = (value) => {
  if (typeof value !== 'string') return null;
  const match = LOGIN_CODE_PATTERN.exec(value);
  if (!match) return null;
  return { projectId: Number(match[1]) };
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const exchangeLoginCode = async ({
  apiUrl,
  projectId,
  code,
  fetchImpl = fetch,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) => {
  const attempt = async () => {
    try {
      return await fetchImpl(`${apiUrl}/auth/project/${projectId}/login-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      return null;
    }
  };
  const isUnavailable = (response) =>
    !response || RETRY_STATUSES.includes(response.status);

  let response = await attempt();
  if (isUnavailable(response)) {
    await delay(retryDelayMs);
    response = await attempt();
  }
  if (isUnavailable(response)) return { ok: false, reason: 'unavailable' };
  if (response.status === 400) return { ok: false, reason: 'refused' };
  if (!response.ok) return { ok: false, reason: `http_${response.status}` };

  let body;
  try {
    body = await response.json();
  } catch (err) {
    return { ok: false, reason: 'invalid_response' };
  }
  if (!body || typeof body.jwt !== 'string' || !body.jwt) {
    return { ok: false, reason: 'invalid_response' };
  }
  return {
    ok: true,
    jwt: body.jwt,
    expireOnClose: body.expireOnClose === true,
  };
};

module.exports = { exchangeLoginCode, parseLoginCode };
