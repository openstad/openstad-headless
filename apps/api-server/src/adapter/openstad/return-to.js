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

const ALLOWED_RETURN_PARAMS = new Set([
  'openstadprojectid',
  'openstadResourceId',
  'pendingBudgetVote',
  'tagIds',
  'statusIds',
  'date',
  'beforeText',
  'afterText',
  'title',
  'summary',
  'description',
  'Id',
  'widgets',
  'aposShareId',
  'aposShareKey',
  'preview',
  'preview_id',
  'preview_nonce',
  'fbclid',
  'sfnsn',
  'mibextid',
  'igshid',
  'gclid',
  'gad_source',
  'gbraid',
  'wbraid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  '_gl',
]);

const ALLOWED_RETURN_PARAM_PREFIXES = ['utm_', 'mtm_', 'pk_', 'tags['];

function isAllowedReturnParam(name) {
  return (
    ALLOWED_RETURN_PARAMS.has(name) ||
    ALLOWED_RETURN_PARAM_PREFIXES.some((prefix) => name.startsWith(prefix))
  );
}

function decodeParamName(pair) {
  try {
    return decodeURIComponent(pair.split('=')[0].replace(/\+/g, ' '));
  } catch (err) {
    return null;
  }
}

function buildLoginRedirectUrl(returnTo, { code, expireOnClose }) {
  const url = new URL(returnTo);
  const loginTokenPair = `openstadlogintoken=${encodeURIComponent(code)}`;
  let hasLoginToken = false;

  const pairs = url.search
    .slice(1)
    .split('&')
    .flatMap((pair) => {
      const name = decodeParamName(pair);
      if (name === 'openstadlogintoken') {
        if (hasLoginToken) return [];
        hasLoginToken = true;
        return [loginTokenPair];
      }
      return name && isAllowedReturnParam(name) ? [pair] : [];
    });

  if (!hasLoginToken) pairs.push(loginTokenPair);
  if (expireOnClose) pairs.push('expireOnClose=1');

  return `${url.origin}${url.pathname}?${pairs.join('&')}`;
}

module.exports = { buildLoginRedirectUrl, canSendJwtTo, setQueryParam };
