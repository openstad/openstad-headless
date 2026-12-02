const express = require('express');
const db = require('../../db');
const auth = require('../../middleware/sequelize-authorization-middleware');
const pagination = require('../../middleware/pagination');
const searchInResults = require('../../middleware/search-in-results');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');
const createError = require('http-errors');
const crypto = require('crypto');
const {
  analyzeSpamPayload,
  isSpamFilterEnabled,
  logSpamAnalysis,
  removeSpamMetaFields,
} = require('../../services/spam-detector');

const SINGLE_EMAIL = /^[^\s,;<>@]+@[^\s,;<>@.]+(?:\.[^\s,;<>@.]+)+$/;

let router = express.Router({ mergeParams: true });

router
  .route('/widgets')
  .get(auth.can('Submission', 'list'))
  .get(function (req, res, next) {
    db.Widget.findAll({
      attributes: ['id', 'description'],
      where: {
        projectId: req.params.projectId,
        type: 'enquete',
      },
    })
      .then((found) => {
        res.json(found);
      })
      .catch(next);
  });

router
  .route('/widgets/:widgetId(\\d+)/count')
  .get(rateLimiter(), function (req, res, next) {
    const widgetId = parseInt(req.params.widgetId);
    if (!widgetId) return next(createError(404, 'Widget not found'));

    db.Submission.scope('defaultScope', {
      method: ['forProjectId', req.params.projectId],
    })
      .count({
        where: {
          widgetId,
          projectId: req.params.projectId,
        },
      })
      .then((count) => {
        res.json({ count });
      })
      .catch(next);
  });

router
  .route('/')

  // list submissions
  // --------------
  .get(auth.can('Submission', 'list'))
  .get(pagination.init)
  .get(function (req, res, next) {
    let where = {};
    req.scope = ['defaultScope'];

    if (req.query.filter || req.query.exclude) {
      req.scope.push({
        method: ['filter', JSON.parse(req.query.filter), req.query.exclude],
      });
    }

    if (req.params && req.params.projectId) {
      req.scope.push({ method: ['forProjectId', req.params.projectId] });
    }

    if (req.query && req.query.includeUser) {
      req.scope.push('includeUser');
    }

    db.Submission.scope(...req.scope)
      .findAndCountAll({
        where,
        offset: req.dbQuery.offset,
        limit: req.dbQuery.limit,
        order: req.dbQuery.order,
      })
      .then(function (result) {
        req.results = result.rows;
        req.dbQuery.count = result.count;
        return next();
      })
      .catch(next);
  })
  .get(auth.useReqUser)
  .get(searchInResults({}))
  .get(pagination.paginateResults)
  .get(function (req, res, next) {
    res.json(req.results);
  })

  // create submission
  // ---------------
  .post(auth.can('Submission', 'create'))
  .post(function (req, res, next) {
    if (req.project?.config?.project?.projectHasEnded) {
      return next(createError(401, 'Dit project is beëindigd'));
    }
    return next();
  })
  .post(rateLimiter(), function (req, res, next) {
    if (isSpamFilterEnabled()) {
      const analysis = analyzeSpamPayload(req.body.submittedData || {}, {
        withDetails: true,
      });
      logSpamAnalysis({ routeName: 'submission', req, analysis });
      req.isSpamSubmission = analysis.isProbablySpam;
    } else {
      req.isSpamSubmission = false;
    }

    const widgetId = req.body.widgetId || null;
    if (widgetId !== null && !/^[1-9]\d*$/.test(String(widgetId))) {
      return next(createError(400, 'Invalid widgetId'));
    }

    const sanitizedSubmittedData = removeSpamMetaFields(
      req.body.submittedData || {}
    );
    let data = {
      submittedData: sanitizedSubmittedData,
      projectId: req.params.projectId,
      widgetId: widgetId === null ? null : parseInt(widgetId, 10),
      userId: req.user.id,
      isSpam: req.isSpamSubmission,
    };

    req.sendConfirmationToUser = data.submittedData.confirmationUser || false;
    // The recipient is read from the widget's configured email field later on.
    req.submittedAnswers = { ...data.submittedData };
    req.sendConfirmationToAdmin = data.submittedData.confirmationAdmin || false;
    req.widgetId = data.widgetId;

    delete data.submittedData.confirmationUser;
    delete data.submittedData.userEmailAddress;
    delete data.submittedData.confirmationAdmin;
    delete data.submittedData.overwriteEmailAddress;

    if (process.env.HASH_IP_ADDRESSES === 'true' && process.env.HASH_IP_SALT) {
      const ipSalt = process.env.HASH_IP_SALT;

      const hash = crypto.createHash('md5');

      hash.update(req.ip + ipSalt);
      const hashedIp = hash.digest('hex');

      data.submittedData.ipAddress = hashedIp;
    }

    // The widget must exist and belong to this project.
    const widgetCheck = data.widgetId
      ? db.Widget.findOne({
          where: { id: data.widgetId, projectId: req.params.projectId },
          attributes: ['id'],
        })
      : Promise.resolve(true);

    widgetCheck
      .then((widget) => {
        if (!widget) throw createError(400, 'Invalid widgetId');
        return db.Submission.authorizeData(data, 'create', req.user).create(
          data
        );
      })
      .then((result) => {
        // Fresh instance: serialize against the requesting user explicitly.
        res.json(result.toJSON(req.user));
        req.results = result;
        return next();
      })
      .catch(next);
  })
  .post(async function (req, res, next) {
    if (req.isSpamSubmission) return next();

    const sendConfirmationToAdmin = req.sendConfirmationToAdmin;

    // Recipients and switches come from the widget config; the request must not pick them
    const widget =
      (req.sendConfirmationToUser || sendConfirmationToAdmin) && req.widgetId
        ? await db.Widget.findOne({
            where: { id: req.widgetId, projectId: req.project.id },
          }).catch((err) => {
            // Response is already sent; log instead of rejecting unhandled.
            console.error('Error loading widget for submission:', err);
            return null;
          })
        : null;
    const sendConfirmationToUser =
      req.sendConfirmationToUser &&
      widget?.config?.confirmation?.confirmationUser === true;
    const emailField = widget?.config?.confirmation?.userEmailAddress;
    const answer = emailField ? req.submittedAnswers?.[emailField] : '';
    // Exactly one address: a comma-separated list would reach several recipients
    const userEmailAddress =
      typeof answer === 'string' && SINGLE_EMAIL.test(answer.trim())
        ? answer.trim()
        : '';

    if (sendConfirmationToAdmin) {
      const overwriteEmailAddress =
        widget?.config?.confirmation?.overwriteEmailAddress || '';
      const emailReceivers = overwriteEmailAddress
        .split(',')
        .map((email) => email.trim())
        .filter((email) => email.length > 0);

      const notificationData = {
        submissionId: req.results.id,
        widgetId: req.widgetId,
      };

      if (emailReceivers.length > 0) {
        notificationData.emailReceivers = emailReceivers;
      }

      db.Notification.create({
        type: 'new enquete - admin',
        projectId: req.project.id,
        data: notificationData,
      }).catch((err) =>
        console.error('Error sending admin notification for submission:', err)
      );
    }

    if (sendConfirmationToUser) {
      const notificationData = {
        type: 'new enquete - user',
        projectId: req.project.id,
        data: {
          submissionId: req.results.id,
          widgetId: req.widgetId,
        },
      };

      if (!!userEmailAddress) {
        notificationData.to = userEmailAddress;
      } else {
        notificationData.data.userId = req?.user?.id || 0;
      }

      if (userEmailAddress || notificationData.data.userId) {
        db.Notification.create(notificationData).catch((err) =>
          console.error('Error sending user notification for submission:', err)
        );
      }
    }
  });

// bulk delete submissions
// ---------
router
  .route('/delete')
  .delete(auth.can('Submission', 'delete'))
  .delete(function (req, res, next) {
    const ids = req.body.ids;
    if (!Array.isArray(ids) || ids.length === 0) {
      return next(createError(400, 'No ids provided'));
    }
    db.Submission.destroy({
      where: { id: ids, projectId: req.params.projectId },
    })
      .then((count) => {
        res.json({ message: `${count} submission(s) deleted successfully.` });
      })
      .catch(next);
  });

// with one existing submission
// --------------------------
router
  .route(
    '/:submissionId([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'
  )
  .all(function (req, res, next) {
    var submissionId = req.params.submissionId;

    req.scope = ['defaultScope'];
    req.scope.push({ method: ['forProjectId', req.params.projectId] });

    //	let where = { projectId }

    db.Submission.scope(...req.scope)
      .findOne({
        where: { id: submissionId, projectId: req.params.projectId },
      })
      .then((found) => {
        if (!found) {
          return next(createError(404, 'Submission not found'));
        }
        req.results = found;
        next();
      })
      .catch(next);
  })

  // view submission
  // -------------
  .get(auth.can('Submission', 'view'))
  .get(auth.useReqUser)
  .get(function (req, res, next) {
    res.json(req.results);
  })

  // update submission
  // ---------------
  .put(auth.useReqUser)
  .put(rateLimiter(), function (req, res, next) {
    var submission = req.results;
    if (!(submission && submission.can && submission.can('update', req.user)))
      return next(createError(403, 'You cannot update this submission'));
    // Identity fields are not editable
    const { projectId, userId, widgetId, ...data } = req.body;

    submission
      .authorizeData(data, 'update')
      .update(data)
      .then((result) => {
        res.json(result);
      })
      .catch(next);
  })

  // delete submission
  // ---------------
  .delete(auth.can('Submission', 'delete'))
  .delete(function (req, res, next) {
    req.results
      .destroy()
      .then(() => {
        res.json({ submission: 'deleted' });
      })
      .catch(next);
  });

module.exports = router;
