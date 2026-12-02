function setQueryParam(url, name, value) {
  const stripped = String(url)
    .replace(new RegExp(`([?&])${name}=[^&]*&`, 'g'), '$1')
    .replace(new RegExp(`[?&]${name}=[^&]*$`), '');

  return `${stripped}${stripped.includes('?') ? '&' : '?'}${name}=${value}`;
}

// Only web URLs may receive a login code; other schemes (javascript:, data:, ...) never.
function canSendJwtTo(url, env = process.env) {
  try {
    const { protocol } = new URL(url);
    if (env.NODE_ENV !== 'production' || env.FORCE_HTTP) {
      return protocol === 'http:' || protocol === 'https:';
    }
    return protocol === 'https:';
  } catch (err) {
    return false;
  }
}

module.exports = { canSendJwtTo, setQueryParam };
