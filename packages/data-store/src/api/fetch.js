import { LocalStorage } from '../../../lib/local-storage';

function clearInvalidToken(api, response) {
  if (!api.currentUserJWT) return;
  const authHeader = response.headers?.get?.('WWW-Authenticate') || '';
  if (response.status !== 401 && !authHeader.includes('invalid_token')) return;

  delete api.currentUserJWT;
  try {
    new LocalStorage({ projectId: api.projectId }).remove('openStadUser');
  } catch (err) {}
}

function makeLocalErrorId() {
  if (typeof window !== 'undefined' && window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function buildEnrichedError({
  message,
  failureType,
  status,
  clientErrorId,
  url,
  method,
  responseBody,
}) {
  const error = new Error(message);
  error.name = 'OpenStadRequestError';
  error.failureType = failureType;
  error.status = status || null;
  error.clientErrorId = clientErrorId || null;
  error.url = url;
  error.method = method;
  error.responseBody = responseBody || null;
  error.referenceId = clientErrorId || null;
  return error;
}

function isAbortError(error) {
  return error?.name === 'AbortError';
}

function dispatchOscError(error) {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof window.CustomEvent !== 'function' ||
    typeof document.dispatchEvent !== 'function'
  ) {
    return;
  }

  let event = new window.CustomEvent('osc-error', { detail: error });
  document.dispatchEvent(event);
}

let oscErrorListenerAttached = false;
function ensureOscErrorListener() {
  if (
    oscErrorListenerAttached ||
    typeof document === 'undefined' ||
    typeof document.addEventListener !== 'function'
  ) {
    return;
  }
  oscErrorListenerAttached = true;
  document.addEventListener('osc-error', (e) => {
    const d = e.detail || {};
    console.error(
      `[osc-error] ${d.method || '?'} ${d.url || '?'} status=${d.status || '?'} message=${d.message || '?'} ref=${d.referenceId || '-'}`
    );
  });
}

async function request(self, url, options, allowedStatuses) {
  const method = (options.method || 'GET').toUpperCase();
  const clientErrorId = makeLocalErrorId();
  const fullUrl = self.apiUrl + url;

  options.headers = options.headers || {};
  options.headers['Content-Type'] =
    options.headers['Content-Type'] || 'application/json';

  if (self.currentUserJWT) {
    options.headers['Authorization'] = 'Bearer ' + self.currentUserJWT;
  }

  let response;
  try {
    response = await fetch(fullUrl, options);
  } catch (networkError) {
    if (isAbortError(networkError)) throw networkError;
    const error = buildEnrichedError({
      message: networkError?.message || 'Network request failed',
      failureType: 'network_error',
      status: null,
      clientErrorId,
      url,
      method,
      responseBody: null,
    });
    dispatchOscError(error);
    throw error;
  }

  clearInvalidToken(self, response);

  if (!response.ok && !allowedStatuses.includes(response.status)) {
    let bodyText = await response.text();
    let body;
    try {
      body = bodyText ? JSON.parse(bodyText) : {};
    } catch (parseError) {
      body = {};
    }

    let error = buildEnrichedError({
      message:
        body.error || body.message || response.statusText || 'Request failed',
      failureType: 'http_error',
      status: response.status,
      clientErrorId,
      url,
      method,
      responseBody: bodyText || null,
    });
    dispatchOscError(error);
    throw error;
  }

  let json;
  try {
    json = await response.json();
  } catch (parseError) {
    if (isAbortError(parseError)) throw parseError;
    const error = buildEnrichedError({
      message: 'Invalid JSON response',
      failureType: 'invalid_json',
      status: response.status,
      clientErrorId,
      url,
      method,
      responseBody: null,
    });
    dispatchOscError(error);
    throw error;
  }

  return { status: response.status, data: json || {} };
}

export default async function doFetch(url = '', options = {}) {
  ensureOscErrorListener();
  if (options.suspense) return undefined;

  const result = await request(this, url, options, []);
  return result.data;
}

export async function fetchWithStatus(
  url = '',
  options = {},
  allowedStatuses = []
) {
  ensureOscErrorListener();
  return request(this, url, options, allowedStatuses);
}
