const rateLimit = require('express-rate-limit');

// Per-user budget for TOTP guesses, independent of session or IP.
// A correct code resets it (see controllers/auth/twoFactor.js).
const limiter = rateLimit({
  keyGenerator: (req) => req.twoFactorKey,
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    req.flash('error', {
      msg: 'Te vaak een onjuiste code ingevoerd, probeer het weer over 15 minuten',
    });
    res.redirect('/login?clientId=' + encodeURIComponent(req.client.clientId));
  },
});

module.exports = [
  (req, res, next) => {
    req.twoFactorLimiter = limiter;
    req.twoFactorKey = `2fa:${req.user.id}`;
    next();
  },
  limiter,
];
