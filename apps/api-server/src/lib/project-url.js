// A project url is stored without protocol: `host[:port][/path]`. Anything
// else (fragment, query, userinfo, whitespace) parses to a different host than
// the one stored, which lets one project capture the CMS routing key of another.
const PROJECT_URL_PATTERN =
  /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?(:\d{1,5})?(\/[a-z0-9._~%/-]*)?$/i;

function isValidProjectUrl(url) {
  return typeof url === 'string' && PROJECT_URL_PATTERN.test(url.trim());
}

module.exports = { isValidProjectUrl };
