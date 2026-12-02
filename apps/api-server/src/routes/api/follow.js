// Follow a project, resource or tag: /api/project/:projectId/follow
//
// A participant only ever sees and changes their own follows. Whether a
// followed item leads to mail is decided by their notification preferences
// (services/notification-preferences.js).
const express = require('express');
const createError = require('http-errors');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');
const db = require('../../db');
const hasRole = require('../../lib/sequelize-authorization/lib/hasRole');
const {
  loadFollowTargets,
  findFollowTarget,
} = require('../../services/follows');

const router = express.Router({ mergeParams: true });

function parseTarget(source) {
  const targetType = source?.targetType;
  const targetId = Number(source?.targetId);
  if (!db.Follow.TARGET_TYPES.includes(targetType)) return null;
  if (!Number.isInteger(targetId) || targetId <= 0) return null;
  return { targetType, targetId };
}

function serialize(follow, target) {
  return {
    id: follow.id,
    projectId: follow.projectId,
    targetType: follow.targetType,
    targetId: follow.targetId,
    createdAt: follow.createdAt,
    target: target || null,
  };
}

// only logged in participants of this project
router.all('*', function (req, res, next) {
  const projectId = Number(req.params.projectId);
  if (
    !req.user?.id ||
    !hasRole(req.user, 'member') ||
    Number(req.user.projectId) !== projectId
  ) {
    return next(createError(401, 'Je moet ingelogd zijn om te kunnen volgen'));
  }
  req.followProjectId = projectId;
  next();
});

router
  .route('/')

  // list own follows, optionally filtered on ?targetType=&targetId=
  .get(async function (req, res, next) {
    try {
      const where = { projectId: req.followProjectId, userId: req.user.id };
      if (req.query.targetType) {
        const target = parseTarget(req.query);
        if (!target) return next(createError(400, 'Ongeldig volg-doel'));
        Object.assign(where, target);
      }
      const follows = await db.Follow.findAll({
        where,
        order: [['createdAt', 'DESC']],
      });
      const targets = await loadFollowTargets(req.followProjectId, follows);
      res.json(
        follows
          .map((follow) =>
            serialize(
              follow,
              targets.get(`${follow.targetType}:${follow.targetId}`)
            )
          )
          // targets that were deleted or are no longer visible
          .filter((follow) => follow.target)
      );
    } catch (err) {
      next(err);
    }
  })

  // follow something; following twice is not an error
  .post(rateLimiter(), async function (req, res, next) {
    try {
      const target = parseTarget(req.body);
      if (!target) return next(createError(400, 'Ongeldig volg-doel'));

      const found = await findFollowTarget({
        projectId: req.followProjectId,
        user: req.user,
        ...target,
      });
      if (!found) return next(createError(404, 'Niet gevonden'));

      const [follow, created] = await db.Follow.findOrCreate({
        where: {
          projectId: req.followProjectId,
          userId: req.user.id,
          ...target,
        },
      });
      res.status(created ? 201 : 200).json(serialize(follow, found));
    } catch (err) {
      next(err);
    }
  });

router
  .route('/:followId(\\d+)')

  // unfollow
  .delete(async function (req, res, next) {
    try {
      const follow = await db.Follow.findOne({
        where: {
          id: Number(req.params.followId),
          projectId: req.followProjectId,
          userId: req.user.id,
        },
      });
      if (!follow) return next(createError(404, 'Niet gevonden'));
      await follow.destroy();
      res.json({ follow: 'deleted' });
    } catch (err) {
      next(err);
    }
  });

module.exports = router;
