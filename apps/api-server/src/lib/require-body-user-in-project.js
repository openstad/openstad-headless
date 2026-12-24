const createError = require('http-errors');
const config = require('config');
const db = require('../db');
const hasRole = require('./sequelize-authorization/lib/hasRole');

async function findSameIdentityInProject(owner, projectId) {
  const identity = owner && owner.idpUser;
  if (
    !identity ||
    !identity.identifier ||
    !identity.provider ||
    identity.provider === 'anonymous'
  ) {
    return null;
  }

  return db.User.unscoped().findOne({
    where: {
      idpUser: { identifier: identity.identifier, provider: identity.provider },
      projectId,
    },
    attributes: ['id'],
    order: [['id', 'ASC']],
  });
}

function foreignOwnerMessage(userId, sameIdentity) {
  if (sameIdentity) {
    return `De gekoppelde gebruiker (ID ${userId}) hoort bij een ander project. Dezelfde persoon heeft in dit project ID ${sameIdentity.id}. Vul dat ID in en sla opnieuw op.`;
  }
  return `De gekoppelde gebruiker (ID ${userId}) hoort bij een ander project of bestaat niet meer. Vul het ID van een gebruiker uit dit project in en sla opnieuw op.`;
}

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
  if (!hasRole(req.user, 'moderator')) return next();

  try {
    const found = await db.User.unscoped().count({
      where: { id: userId, projectId: req.params.projectId },
    });
    if (found) return next();

    const isCurrentOwner =
      !!req.results && userId === Number(req.results.userId);
    if (!isCurrentOwner) {
      return next(
        createError(
          400,
          `Gebruiker met ID ${userId} hoort niet bij dit project.`
        )
      );
    }

    const owner = await db.User.unscoped().findOne({
      where: { id: userId },
      attributes: ['projectId', 'idpUser'],
    });
    if (owner && String(owner.projectId) === String(config.admin.projectId)) {
      return next();
    }

    const sameIdentity = await findSameIdentityInProject(
      owner,
      req.params.projectId
    );
    return next(createError(400, foreignOwnerMessage(userId, sameIdentity)));
  } catch (err) {
    return next(err);
  }
};
