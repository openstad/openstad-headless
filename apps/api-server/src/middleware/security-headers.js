const config = require('config');
const prefillAllowedDomains = require('../services/prefillAllowedDomains');
const URL = require('url').URL;

const PUBLIC_PATH =
  /^(\/api\/repo|\/api\/template|\/api\/area|\/api\/widget|\/api\/image|\/api\/document|\/api\/widget-type|\/widget|\/api\/project\/0\/tag|\/api\/pending-budget-vote|\/$)/;

const stripWww = (d) => (d && d.startsWith('www.') ? d.slice(4) : d);

function isPublicPath(req) {
  return (
    PUBLIC_PATH.test(req.path) ||
    /^\/api\/lock(\/[^/]*)?$/.test(req.path) ||
    (/^\/api\/user/.test(req.path) && req.method == 'GET') ||
    (/^\/api\/project$/.test(req.path) && req.method == 'GET')
  );
}

function allowedOrigin(req) {
  const origin = req.headers && req.headers.origin;
  if (!origin || origin === 'null') return null;

  let host;
  try {
    host = new URL(origin).host;
  } catch (err) {
    return null;
  }

  const allowedDomains = prefillAllowedDomains(
    (req.project && req.project.config && req.project.config.allowedDomains) ||
      config.allowedDomains ||
      [],
    req.project?.url
  );

  return allowedDomains.some((d) => stripWww(d) === stripWww(host))
    ? origin
    : null;
}

module.exports = function (req, res, next) {
  if (
    config.dev &&
    config.dev['Header-Access-Control-Allow-Origin'] &&
    process.env.NODE_ENV == 'development'
  ) {
    res.header(
      'Access-Control-Allow-Origin',
      config.dev['Header-Access-Control-Allow-Origin']
    );
  } else {
    const origin = allowedOrigin(req);
    if (origin) {
      res.header('Access-Control-Allow-Origin', origin);
      res.vary('Origin');
    } else if (isPublicPath(req)) {
      res.header('Access-Control-Allow-Origin', '*');
    } else {
      res.header(
        'Access-Control-Allow-Origin',
        config.url || req.protocol + '://' + req.host
      );
    }
  }
  res.header(
    'Access-Control-Allow-Methods',
    'GET,PUT,POST,DELETE,OPTIONS,PATCH'
  );
  res.header(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, Content-Length, X-Requested-With, x-http-method-override'
  );
  res.header('Access-Control-Expose-Headers', 'WWW-Authenticate');

  if (process.env.NODE_ENV != 'development') {
    res.header('Content-type', 'application/json; charset=utf-8');
    res.header(
      'Strict-Transport-Security',
      'max-age=31536000 ; includeSubDomains'
    );
    res.header('X-Frame-Options', 'sameorigin');
    res.header('X-XSS-Protection', '0');
    res.header('X-Content-Type-Options', 'nosniff');
    res.header('Referrer-Policy', 'origin');
    res.header('Expect-CT', 'max-age=86400, enforce');
    res.header('Feature-Policy', "vibrate 'none'; geolocation 'none'");
  }

  res.removeHeader('Date');

  if (req.method === 'OPTIONS') {
    return res.end();
  }
  return next();
};
