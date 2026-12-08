const Url = require('url');

// Routing key of a project: host + path (without trailing slash) as parsed from
// its url. Returns null when parsing dropped part of the stored url (fragment,
// query, userinfo), because such a url would resolve to another project's key.
function projectDomainKey(projectUrl) {
  if (typeof projectUrl !== 'string') return null;
  const url = Url.parse(projectUrl);
  if (!url.host) return null;
  const key = url.host + (url.path && url.path != '/' ? url.path : '');
  const stored = projectUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  return key.toLowerCase() === stored.toLowerCase() ? key : null;
}

module.exports = { projectDomainKey };
