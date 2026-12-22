const rateLimit = require('express-rate-limit');
const normalizePhoneNumber = require('../utils/normalizePhoneNumber');

const failCallback = function (req, res, next, options) {
  req.flash('error', { msg: options.message });
  const clientConfig = req.client.config ? req.client.config : {};
  const redirectUrl =
    clientConfig && clientConfig.emailRedirectUrl
      ? clientConfig.emailRedirectUrl
      : req.redirectUri
        ? encodeURIComponent(req.redirectUri)
        : '';
  res.redirect(
    '/login?clientId=' + req.client.clientId + '&redirect_uri=' + redirectUrl
  ); // brute force protection triggered, send them back to the login page
};

// Keys never use the session id (a client can drop its cookie to get a fresh
// one) and never an attacker-chosen body field unless the route says that
// field is the account being targeted.
const normalizeIdentifier = (value, field) =>
  field === 'phoneNumber'
    ? normalizePhoneNumber(value)
    : typeof value === 'string'
      ? value.trim().toLowerCase()
      : '';

const bruteKeyFor = (req, field) =>
  [
    req.ip,
    req.client?.id || '',
    field ? normalizeIdentifier(req.body && req.body[field], field) : '',
  ].join('|');
exports.bruteKeyFor = bruteKeyFor;

const buildLimiter = (max) =>
  rateLimit({
    keyGenerator: (req, res) => req.bruteKey,
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message:
      'U heeft te vaak gepoogd in te loggen, probeer het weer over 15 minuten',
    handler: failCallback,
  });

// Limiter keyed on ip|client only. A successful login must not reset this
// bucket (an attacker with an own account could), so resetKey is a no-op.
const keepBucket = { resetKey() {} };
const byClient = (max) => {
  const limiter = buildLimiter(max);
  return [
    function (req, res, next) {
      req.brute = keepBucket;
      req.bruteKey = bruteKeyFor(req);
      return next();
    },
    limiter,
  ];
};

// Extra limiter keyed on ip|client|identifier; only meant to be chained after
// a byClient limiter, so rotating the identifier never escapes that one.
const byIdentifier = (max, field) => {
  const limiter = buildLimiter(max);
  return function (req, res, next) {
    if (!normalizeIdentifier(req.body && req.body[field], field)) return next();
    req.brute = limiter;
    req.bruteKey = bruteKeyFor(req, field);
    return limiter(req, res, next);
  };
};

exports.user = byClient(50);
exports.userVeryRestricted = byClient(5);
exports.global = byClient(1000);

// Routes where the body field is the account being guessed against.
exports.userByEmail = [...exports.user, byIdentifier(50, 'email')];

// Routes that send e-mail/SMS or take one-time tokens: strict ip|client limit
// with an own instance per route group, never shared with exports.user.
exports.urlLoginByEmail = [...byClient(50), byIdentifier(5, 'email')];
exports.urlAuthenticate = byClient(50);
exports.phoneByNumber = [...byClient(5), byIdentifier(5, 'phoneNumber')];
