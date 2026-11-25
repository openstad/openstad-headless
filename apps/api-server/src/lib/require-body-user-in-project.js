const createError = require('http-errors');
const db = require('../db');

// A userId in the request body may only point to a user of the request's
// project; otherwise the serialized user would leak data of other projects.
module.exports = async function requireBodyUserInProject(req, res, next) {
  const raw = req.body && req.body.userId;
  if (!raw) return next();

  const userId =
    typeof raw === 'number' || typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isInteger(userId) || userId <= 0)
    return next(createError(400, 'Invalid userId'));
  if (req.user && userId === req.user.id) return next();

  try {
    const found = await db.User.unscoped().count({
      where: { id: userId, projectId: req.params.projectId },
    });
    if (!found) return next(createError(400, 'User not found'));
    return next();
  } catch (err) {
    return next(err);
  }
};
