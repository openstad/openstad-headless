const fieldsOutcome = (data) => ({
  type: 'fields',
  pendingJwt: data.pendingJwt,
  missingFields: data.missingFields,
  labels: data.labels || {},
  privacy: data.privacy || null,
});

export function outcomeFromGateResult(result) {
  if (result.status === 200) return { type: 'loggedIn', jwt: result.data.jwt };
  if (result.status === 409 && result.data.status === 'fields_required') {
    return fieldsOutcome(result.data);
  }
  if (result.status === 409 && result.data.status === 'uniquecode_required') {
    return { type: 'uniquecode' };
  }
  return { type: 'redirect' };
}

export async function exchangeKnownIdentities({ api, projectId, identities }) {
  for (const identity of identities) {
    const result = await api.user.exchangeLogin({
      projectId,
      sourceJwt: identity.jwt,
    });
    if (result.status === 401 || result.status === 403) continue;
    return outcomeFromGateResult(result);
  }
  return { type: 'redirect' };
}

export function outcomeFromCodeResult(result) {
  if (result.status === 400) return { type: 'error', error: 'code_required' };
  if (result.status === 401) return { type: 'error', error: 'invalid_code' };
  if (result.status === 429) {
    if (result.data?.status === 'client_locked') return { type: 'redirect' };
    return { type: 'error', error: 'too_many_attempts' };
  }
  return outcomeFromGateResult(result);
}

export function outcomeFromFieldsResult(result) {
  if (result.status === 422) {
    const invalidFields = result.data?.invalidFields || ['accessCode'];
    const onlyAccessCode =
      invalidFields.length === 1 && invalidFields[0] === 'accessCode';
    return {
      type: 'error',
      error: onlyAccessCode ? 'invalid_access_code' : 'invalid_fields',
      invalidFields,
    };
  }
  return outcomeFromGateResult(result);
}

export function popupLoginUrl(url) {
  const popupUrl = new URL(url);
  popupUrl.searchParams.set('popup', '1');
  return popupUrl.toString();
}

export function waitForPopupLogin({
  popup,
  apiOrigin,
  projectId,
  win = window,
  readJwt = () => null,
  exchangeCode,
}) {
  const jwtBeforePopup = readJwt();
  return new Promise((resolve) => {
    const stopWaiting = () => {
      win.removeEventListener('message', onMessage);
      win.clearInterval(timer);
    };
    const finish = (jwt) => {
      stopWaiting();
      resolve(jwt);
    };
    const onMessage = (event) => {
      const data = event.data || {};
      if (event.source !== popup || event.origin !== apiOrigin) return;
      if (data.type !== 'openstad-login') return;
      if (String(data.projectId) !== String(projectId)) return;
      if (typeof data.code !== 'string') return;
      stopWaiting();
      exchangeCode(data.code).then(
        (jwt) => resolve(jwt || null),
        () => resolve(null)
      );
    };
    const timer = win.setInterval(() => {
      const storedJwt = readJwt();
      if (storedJwt && storedJwt !== jwtBeforePopup) {
        popup.close();
        finish(storedJwt);
      } else if (popup.closed) finish(null);
    }, 500);
    win.addEventListener('message', onMessage);
  });
}
