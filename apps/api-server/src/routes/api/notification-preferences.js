// The notification groups a participant can switch on and off, with their own
// current choices: /api/project/:projectId/notification-preferences
//
// Changing them goes through the user update (PUT /user/:id with
// `notificationSettings` and `emailNotificationConsent`).
const express = require('express');
const createError = require('http-errors');
const db = require('../../db');
const hasRole = require('../../lib/sequelize-authorization/lib/hasRole');
const {
  describeNotificationPreferences,
} = require('../../services/notification-preferences');

const router = express.Router({ mergeParams: true });

router.get('/', async function (req, res, next) {
  try {
    if (
      !req.user?.id ||
      !hasRole(req.user, 'member') ||
      Number(req.user.projectId) !== Number(req.params.projectId)
    ) {
      return next(createError(401, 'Je moet ingelogd zijn'));
    }
    const user = await db.User.unscoped().findOne({
      where: { id: req.user.id, projectId: req.params.projectId },
      attributes: [
        'id',
        'email',
        'emailNotificationConsent',
        'notificationSettings',
      ],
    });
    if (!user) return next(createError(404, 'Gebruiker niet gevonden'));
    res.json(describeNotificationPreferences(user));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
