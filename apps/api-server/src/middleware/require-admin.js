const createError = require('http-errors');
const hasRole = require('../lib/sequelize-authorization/lib/hasRole');

// Mirrors the admin panel, which shows these features to admins only.
module.exports = function requireAdmin(req, res, next) {
  if (hasRole(req.user, 'admin')) return next();
  return next(createError(403, 'Je hebt hier geen rechten voor'));
};
