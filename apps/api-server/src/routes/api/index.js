const express = require('express');
const bruteForce = require('../../middleware/brute-force');
const dbQuery = require('../../middleware/dbQuery');
const sorting = require('../../middleware/sorting');
const auditLogMiddleware = require('../../middleware/audit-log');
const auditLogService = require('../../services/audit-log');

auditLogService.init();

const router = express.Router({ mergeParams: true });

// brute force
//router.use( bruteForce.globalMiddleware );
//router.post( '*', bruteForce.postMiddleware );

// dbQuery middleware
router.use(dbQuery);
router.use(sorting);

// audit logging
router.use(auditLogMiddleware());

// projects
router.use('/project', require('./project'));

// comments
router.use(
  '/project/:projectId(\\d+)(/resource/:resourceId(\\d+))?/comment',
  require('./comment')
);

// resources
router.use(
  '/project/:projectId(\\d+)/resource/:resourceId(\\d+)/links',
  require('./resource-links')
);
router.use(
  '/project/:projectId(\\d+)/resource/:resourceId(\\d+)/contact',
  require('./resource-contact')
);
router.use('/project/:projectId(\\d+)/link-options', require('./link-options'));
router.use('/project/:projectId(\\d+)/resource', require('./resource'));
//router.use( '/project/:projectId(\\d+)/resource', require('./resource.old') );

// polls
router.use(
  '/project/:projectId(\\d+)(/resource/:resourceId(\\d+))?/poll',
  require('./poll')
);

// tags
router.use('/project/:projectId(\\d+)/tag', require('./tag'));
router.use('/project/0/tag', require('./tag'));

// pending budget votes (cross-device stem-begroot selections)
router.use('/pending-budget-vote', require('./pending-budget-vote'));

// statuses
router.use('/project/:projectId(\\d+)/status', require('./status'));

// users
router.use('/project/:projectId(\\d+)/user', require('./user'));
router.use(
  '/project/:projectId(\\d+)/user/:userId(\\d+)/activity',
  require('./user-activity')
);
router.use(
  '/project/:projectId(\\d+)/user/:userId(\\d+)/api-token',
  require('./api-token')
);
router.use(
  '/project/:projectId(\\d+)/api-token',
  require('./api-token').projectRouter
);
router.use('/user', require('./user'));

// follows and notification preferences
router.use('/project/:projectId(\\d+)/follow', require('./follow'));
router.use(
  '/project/:projectId(\\d+)/notification-preferences',
  require('./notification-preferences')
);

// submissions
router.use('/project/:projectId(\\d+)/submission', require('./submission'));

// vote
router.use('/project/:projectId(\\d+)/vote', require('./vote'));

// choices-guide
router.use('/project/:projectId(\\d+)/choicesguide', require('./choicesguide'));

// actions
router.use('/project/:projectId(\\d+)/action', require('./action'));

// reporting endpoints (Power BI) — path-scoped by projectId (issue #1651).
// Versioned per NLgov API Design Rules (brain 444); no external consumers on
// an unversioned path existed yet, so this is a straight move, not a dual-mount.
router.use('/project/:projectId(\\d+)/reports/v1', require('./reports'));

//widgets
router.use(
  '/project/:projectId(\\d+)/widgets/:widgetId(\\d+)/versions',
  require('./widget-version')
);
router.use('/project/:projectId(\\d+)/widgets', require('./widget'));

router.use('/project/:projectId(\\d+)/upload', require('./upload'));

// locks
router.use('/lock', require('./lock'));

// To do test and fix log API
//router.use( '/project/:projectId(\\d+)/log', require('./log') );

router.use('/image', require('./image-verification-link'));

router.use('/document', require('./document-verification-link'));

// area on project and no project route, system wide the same
router.use('/project/:projectId(\\d+)/area', require('./area'));
router.use('/area', require('./area'));

router.use('/project/:projectId(\\d+)/datalayer', require('./datalayer'));
router.use('/datalayer', require('./datalayer'));

router.use('/project/:projectId(\\d+)/markers', require('./markers'));

router.use('/repo', require('./template')); // backwards compatibility
router.use('/template', require('./template'));

// audit logs
router.use('/project/:projectId(\\d+)/audit-log', require('./audit-log'));
router.use('/audit-log', require('./audit-log'));

module.exports = router;
