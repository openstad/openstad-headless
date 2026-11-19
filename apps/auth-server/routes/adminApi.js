const passport = require('passport');

const adminApiUserController = require('../controllers/admin/api/user');
const adminApiClientController = require('../controllers/admin/api/client');
const adminApiRoleController = require('../controllers/admin/api/role');
const adminApiUniqueCodeController = require('../controllers/admin/api/uniqueCode');
const adminApiAccessCodeController = require('../controllers/admin/api/accessCode');
const adminApiUniqueCodeLoginController = require('../controllers/admin/api/uniqueCodeLogin');

//MIDDLEWARE
const adminMiddleware = require('../middleware/admin');
const clientMw = require('../middleware/client');
const userMw = require('../middleware/user');
const tokenMw = require('../middleware/token');
const authMw = require('../middleware/auth');
const passwordResetMw = require('../middleware/passwordReset');
const roleMw = require('../middleware/role');
const codeMw = require('../middleware/code');
const accessCodeMw = require('../middleware/access-code');
const logMw = require('../middleware/log');
const securityHeadersMw = require('../middleware/security-headers');

module.exports = (app) => {
  app.use('/api/admin', securityHeadersMw);
  app.use('/api/admin', [
    passport.authenticate(['basic', 'oauth2-client-password'], {
      session: false,
    }),
  ]);

  /**
   *  Simple CRUD API for users
   */
  app.get('/api/admin/users', userMw.withAll, adminApiUserController.all);
  app.get(
    '/api/admin/user/:userId',
    clientMw.withAll,
    roleMw.withAll,
    userMw.withOne,
    adminApiUserController.show
  );
  // todo: dit maakt een password aan; waarom is dat?
  // todo: volgens mij doet dit niets met role
  app.post(
    '/api/admin/user',
    clientMw.withAll,
    roleMw.withAll,
    userMw.create,
    userMw.saveRoles,
    adminApiUserController.create
  );
  // todo: waarom is onderstaand geen put of patch?
  app.post(
    '/api/admin/user/:userId',
    clientMw.withAll,
    roleMw.withAll,
    userMw.withOne,
    // Must run before update/saveRoles, so roles in this request cannot link the user
    userMw.ensureIdentityWriteAllowed,
    userMw.update,
    userMw.saveRoles,
    adminApiUserController.update
  );
  // todo: waarom is onderstaand geen delete?
  app.post(
    '/api/admin/user/:userId/delete',
    userMw.withOne,
    userMw.ensureDeleteAllowed,
    userMw.deleteOne,
    adminApiUserController.delete
  );

  // add endpoint for fetchin a csrf session token
  app.post(
    '/api/admin/csrf-session-token',
    userMw.withAll,
    adminApiUserController.csrfSessionToken
  );

  /**
   *  Simple CRUD API for clients
   */
  app.get(
    '/api/admin/clients',
    adminMiddleware.ensureAdminClient,
    clientMw.withAll,
    adminApiClientController.all
  );
  app.get(
    '/api/admin/client/:clientId',
    clientMw.withOne,
    adminMiddleware.ensureOwnClient,
    adminApiClientController.show
  );
  app.post(
    '/api/admin/client',
    adminMiddleware.ensureAdminClient,
    clientMw.create,
    adminApiClientController.create
  );
  app.post(
    '/api/admin/client/:clientId',
    clientMw.withOne,
    adminMiddleware.ensureOwnClient,
    clientMw.update,
    adminApiClientController.update
  );
  app.post(
    '/api/admin/client/:clientId/delete',
    clientMw.withOne,
    adminMiddleware.ensureOwnClient,
    clientMw.deleteOne,
    adminApiClientController.delete
  );

  /**
   *  GET all roles API, only reading allowed
   */
  app.get('/api/admin/roles', roleMw.withAll, adminApiRoleController.all);

  /**
   * Simple CRUD + more api API
   */
  app.get(
    '/api/admin/unique-codes',
    clientMw.withOne,
    adminMiddleware.ensureOwnClient,
    codeMw.withAll,
    adminApiUniqueCodeController.all
  );
  app.get(
    '/api/admin/unique-code/generator-status',
    clientMw.withOne,
    adminMiddleware.ensureOwnClient,
    adminApiUniqueCodeController.generatorStatus
  );
  app.get(
    '/api/admin/unique-code/:codeId',
    codeMw.withOne,
    adminApiUniqueCodeController.show
  );
  app.post(
    '/api/admin/unique-code',
    clientMw.withOne,
    adminMiddleware.ensureOwnClient,
    codeMw.create,
    adminApiUniqueCodeController.created
  );
  app.post(
    '/api/admin/unique-code/:codeId/delete',
    codeMw.deleteOne,
    adminApiUniqueCodeController.delete
  );
  app.post(
    '/api/admin/unique-code/:codeId/reset',
    codeMw.withOne,
    codeMw.reset,
    adminApiUniqueCodeController.reset
  );

  if (process.env.MULTI_PROJECT_LOGIN === 'true') {
    app.post(
      '/api/admin/unique-code-login',
      adminApiUniqueCodeLoginController.post
    );
  }

  app.get(
    '/api/admin/access-code',
    clientMw.withOne,
    adminMiddleware.ensureOwnClient,
    accessCodeMw.withAll,
    adminApiAccessCodeController.all
  );
  app.post(
    '/api/admin/access-code',
    clientMw.withOne,
    adminMiddleware.ensureOwnClient,
    accessCodeMw.create,
    adminApiAccessCodeController.created
  );
  app.post(
    '/api/admin/access-code/:codeId/delete',
    accessCodeMw.deleteOne,
    adminApiAccessCodeController.delete
  );

  // only use this error handler middleware in "/api" based routes in order to output the errors as JSON instead of HTML
  app.use('/api/admin/', function (err, req, res, next) {
    var status = err.status || 500;
    var userIsAdmin = req.user && req.user.role && req.user.role === 'admin';
    var isDev = process.env.NODE_ENV === 'development';
    var showDebug = isDev || userIsAdmin;

    if (status >= 500) {
      console.error(err.stack || err);
    }

    res.status(status);
    res.send({
      message:
        status >= 500 && !showDebug ? 'Er is iets misgegaan' : err.message,
    });
  });
};
