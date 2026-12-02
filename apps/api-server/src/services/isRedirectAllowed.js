const db = require('../db');
const prefillAllowedDomains = require('./prefillAllowedDomains');
const isRedirectAllowed = async (projectId, redirectUri) => {
  if (!projectId || !redirectUri) return false;

  const project = await db.Project.findByPk(projectId);
  if (!project) return false;
  let allowedDomains = prefillAllowedDomains(
    project?.config?.allowedDomains || [],
    project?.url
  );

  allowedDomains = allowedDomains.map((domain) => {
    // check if url has http or https and add http if not
    if (!domain.startsWith('http://') && !domain.startsWith('https://')) {
      domain = 'http://' + domain; // add http so we can parse the url
    }
    try {
      let url = new URL(domain);
      // remove wwww
      if (url.host.startsWith('www.')) {
        url.host = url.host.slice(4);
      }
      return url.host;
    } catch (e) {
      console.log(
        `Error parsing allowed domain: ${domain}, project ID: ${projectId}`
      );
      return false;
    }
  });

  let redirectHost;
  try {
    if (
      redirectUri.startsWith('http%3A%2F%2F') ||
      redirectUri.startsWith('https%3A%2F%2F')
    ) {
      redirectUri = decodeURIComponent(redirectUri);
    }
    const parsed = new URL(redirectUri);
    // the host of a non-web scheme (javascript://host/...) must not pass the allowlist
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
      return false;
    redirectHost = parsed.host;
  } catch (e) {
    console.log(`Error parsing redirect URI project ID: ${projectId}`);
    return false;
  }

  if (!redirectHost) return false;

  if (redirectHost.startsWith('www.')) {
    redirectHost = redirectHost.slice(4);
  }

  if (allowedDomains.includes(redirectHost)) {
    return true;
  }

  return false;
};

module.exports = isRedirectAllowed;
