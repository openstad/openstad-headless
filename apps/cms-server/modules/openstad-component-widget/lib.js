const SCRIPT_TAG = /<script[^>]*\s+src=(["'])(.*?)\1[^>]*><\/script>/i;

// Accepts a bare url or a pasted <script src="..."> tag and returns the url.
function extractComponentUrl(input) {
  if (typeof input !== 'string') return '';
  const match = input.match(SCRIPT_TAG);
  return (match ? match[2] : input).trim();
}

// Component scripts are served by the api-server, so only http(s) urls on the
// origin of API_URL are allowed.
function isAllowedComponentUrl(url, apiUrl) {
  try {
    const target = new URL(url);
    const allowed = new URL(apiUrl);
    return (
      ['http:', 'https:'].includes(target.protocol) &&
      target.origin === allowed.origin
    );
  } catch {
    return false;
  }
}

module.exports = { extractComponentUrl, isAllowedComponentUrl };
