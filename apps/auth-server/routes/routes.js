const passport = require('passport');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');

//CONTROLERS
const oauth2Controller = require('../controllers/oauth/oauth2');
const tokenController = require('../controllers/oauth/token');
const userController = require('../controllers/user/user');

//AUTH CONTROLLERS
const authChoose = require('../controllers/auth/choose');
const authUrl = require('../controllers/auth/url');
const authPhonenumber = require('../controllers/auth/phonenumber');
const authForgot = require('../controllers/auth/forgot');
const authAnonymous = require('../controllers/auth/anonymous');
const authLocal = require('../controllers/auth/local');
const authCode = require('../controllers/auth/code');
const authRequiredFields = require('../controllers/auth/required');
const authTwoFactor = require('../controllers/auth/twoFactor');
const authUnsubscribe = require('../controllers/auth/unsubscribe');

//MIDDLEWARE
const clientMw = require('../middleware/client');
const userMw = require('../middleware/user');
const bruteForce = require('../middleware/bruteForce');
const normalizeEmailMw = require('../middleware/normalizeEmail');
const reuseSessionForAdminLogin = require('../middleware/adminLoginSessionReuse');
const endCodeOnlySessionForOtherClients = require('../middleware/codeOnlySessionGuard');
const authMw = require('../middleware/auth');
const twoFactorLimiter = require('../middleware/twoFactorLimiter');
const passwordResetMw = require('../middleware/passwordReset');
const logMw = require('../middleware/log');
const currentClientAuthMw = require('../middleware/currentClientAuth');

//UTILS
const clientAuth = require('../utils/clientAuth');
const getClientIdFromRequest = require('../utils/getClientIdFromRequest');

//MODELS
const db = require('../db');

const loginBruteForce = bruteForce.userByEmail;
const uniqueCodeBruteForce = bruteForce.user;
const phonenumberBruteForce = bruteForce.phoneByNumber;
const smsCodeBruteForce = bruteForce.user;
const emailUrlBruteForce = bruteForce.urlLoginByEmail;
const emailUrlAuthenticateBruteForce = bruteForce.urlAuthenticate;

const csurf = require('csurf');

const accessCodeMw = require('../middleware/access-code');

/**
 * In same case we want to directly submit to oAuth api from another url.
 * In order to allow for this we use one time session Tokens, that the external domain can fetch and
 * validate their request with, in this case we validatate
 * Currenlty we don't validate with the user sessions,
 * there is a very short expiration date.
 * and invalidate them after use.
 * We assume this is enough for now.
 * Theoretically the redirects of the oAuth protocol in this server,
 * don't allow for redirect back to an unauthorized domain, but in case that fails this is a backup
 */
const csrfProtection = async (req, res, next) => {
  if (req.body && req.body.externalCSRF) {
    let csrfToken;

    try {
      /**
       * Only select tokens that are younger then 10 minutes
       */
      const minutes = 10;
      const date = new Date();
      const timeAgo = new Date(date.setTime(date.getTime() - minutes * 60000));

      csrfToken = await db.ExternalCsrfToken.findOne({
        where: {
          token: req.body.externalCSRF,
          createdAt: {
            [db.Sequelize.Op.gte]: timeAgo,
          },
        },
        order: [['createdAt', 'DESC']],
      });
    } catch (e) {
      return next(e);
    }

    // in case a valid csrf token is found set to used it and move on.
    if (csrfToken) {
      try {
        await csrfToken.update({ used: true });
      } catch (e) {
        return next(e);
      }
      return next();
    } else {
      return next(new Error('Invalid CSRF token', 403));
    }
  } else {
    return csurf({
      cookie: {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE_OFF === 'yes' ? false : true,
        sameSite: process.env.CSRF_SAME_SITE_OFF === 'yes' ? false : true,
      },
    })(req, res, next);
  }
};

const addCsrfGlobal = (req, res, next) => {
  req.nunjucksEnv.addGlobal('csrfToken', req.csrfToken());
  next();
};

module.exports = function (app) {
  app.use(rateLimiter());
  app.use(function (req, res, next) {
    // load env sheets that have been set for complete Environment, not specific for just one client
    if (process.env.STYLESHEETS) {
      const sheets = process.env.STYLESHEETS.split(',');
      //make sure we
      res.locals.envStyleSheets = sheets;
    }

    // load env sheets that have been set for complete Environment, not specific for just one client
    if (process.env.LOGO) {
      res.locals.logo = process.env.LOGO;
    }

    if (process.env.DEFAULT_FAVICON) {
      res.locals.favicon = process.env.DEFAULT_FAVICON;
    }

    next();
  });

  /**
   * Log urls
   */
  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.VERBOSE_LOGGING === 'true'
  ) {
    app.use((req, res, next) => {
      res.on('finish', () => {
        const ts = new Date().toISOString();
        const clientId = req.client?.id || '';
        const log = `[${ts}] ${req.method}:${req.url} ${res.statusCode}${clientId ? ` clientId=${clientId}` : ''}`;
        console.log(log);
      });
      next();
    });
  }

  app.get('/', authLocal.index);

  /**
   * Login routes for clients,
   * checks if one or more options of authentications is available
   * and either shows choice or redirects if one option
   */
  app.get('/login/:priviligedRoute?', clientMw.withOne, authChoose.index);

  /**
   * Shared middleware for all auth routes, adding client and bruteforce
   */
  app.use('/auth', [
    normalizeEmailMw,
    clientMw.withOne,
    currentClientAuthMw,
    bruteForce.global,
  ]);

  /**
   * Login & register with local login
   */
  //shared middleware
  const localSharedMW = [
    clientMw.setAuthType('Local'),
    csrfProtection,
    addCsrfGlobal,
  ];
  //routes
  app.get(
    '/auth/local/login/:priviligedRoute?',
    [...localSharedMW],
    clientMw.validate,
    authLocal.login
  );
  app.post(
    '/auth/local/login/:priviligedRoute?',
    [...localSharedMW],
    clientMw.validate,
    csrfProtection,
    loginBruteForce,
    authMw.validateLogin,
    authLocal.postLogin
  );
  app.get(
    '/auth/local/register',
    [...localSharedMW],
    clientMw.validate,
    csrfProtection,
    addCsrfGlobal,
    authLocal.register
  );
  app.post(
    '/auth/local/register',
    [...localSharedMW],
    clientMw.validate,
    csrfProtection,
    addCsrfGlobal,
    userMw.validateUser,
    userMw.validateUniqueEmail,
    authLocal.postRegister
  );

  /**
   * Deal with forgot password
   */
  app.get('/auth/local/forgot', [...localSharedMW], authForgot.forgot);
  app.post('/auth/local/forgot', [...localSharedMW], authForgot.postForgot);
  app.get(
    '/auth/local/reset',
    [...localSharedMW],
    passwordResetMw.validate,
    authForgot.reset
  );
  app.post(
    '/auth/local/reset',
    [...localSharedMW],
    passwordResetMw.validate,
    userMw.validatePassword,
    authForgot.postReset
  );

  /**
   * Auth routes for URL login
   */
  // shared middleware
  ///app.use('/auth/url', );

  // routes
  app.get(
    '/auth/url/login/:priviligedRoute?',
    clientMw.setAuthType('Url'),
    clientMw.validate,
    csrfProtection,
    addCsrfGlobal,
    authUrl.login
  );
  app.get(
    '/auth/url/confirmation',
    clientMw.setAuthType('Url'),
    csrfProtection,
    addCsrfGlobal,
    authUrl.confirmation
  );
  app.post(
    '/auth/url/login/:priviligedRoute?',
    clientMw.setAuthType('Url'),
    clientMw.validate,
    csrfProtection,
    emailUrlBruteForce,
    authUrl.postLogin
  );
  app.get(
    '/auth/url/authenticate',
    clientMw.setAuthType('Url'),
    csrfProtection,
    addCsrfGlobal,
    authUrl.authenticate
  );
  app.post(
    '/auth/url/authenticate',
    clientMw.setAuthType('Url'),
    csrfProtection,
    emailUrlAuthenticateBruteForce,
    authUrl.postAuthenticate
  );

  // admin login routes redirect to normal login but with priviliged params
  app.get(
    '/auth/admin/login',
    [csrfProtection, addCsrfGlobal, reuseSessionForAdminLogin],
    (req, res, next) => {
      const queryIndex = req.originalUrl.indexOf('?');
      const queryString =
        queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';

      res.redirect('/login/admin' + queryString);
    }
  );

  /**
   * Auth routes for Unsubscribe from emails
   */
  app.get('/auth/unsubscribe', authUnsubscribe.info);

  /**
   * Auth routes for Anonymous login
   */
  // shared middleware
  app.use('/auth/anonymous', [
    clientMw.withOne,
    clientMw.setAuthType('Anonymous'),
    clientMw.validate,
    csrfProtection,
    addCsrfGlobal,
  ]);

  // routes
  app.get('/auth/anonymous/info', authAnonymous.info);
  app.get('/auth/anonymous/login', authAnonymous.login);
  app.get('/auth/anonymous/register', authAnonymous.register);

  /**
   * Auth routes for phone/sms login
   */
  // shared middleware
  app.use('/auth/phonenumber', [
    clientMw.withOne,
    clientMw.setAuthType('Phonenumber'),
    clientMw.validate,
  ]);

  // routes
  app.get(
    '/auth/phonenumber/login',
    csrfProtection,
    addCsrfGlobal,
    authPhonenumber.login
  );
  app.post(
    '/auth/phonenumber/login',
    csrfProtection,
    phonenumberBruteForce,
    authPhonenumber.postLogin
  );
  app.get(
    '/auth/phonenumber/sms-code',
    csrfProtection,
    addCsrfGlobal,
    authPhonenumber.smsCode
  );
  app.post(
    '/auth/phonenumber/sms-code',
    csrfProtection,
    smsCodeBruteForce,
    authPhonenumber.postSmsCode
  );

  /**
   * Auth routes for AccessCode
   */
  app.post(
    '/api/validation/code/',
    accessCodeMw.validateLimiter,
    accessCodeMw.validate
  );

  /**
   * Auth routes for UniqueCode
   */
  app.use('/auth/code', [
    clientMw.withOne,
    clientMw.setAuthType('UniqueCode'),
    clientMw.validate,
  ]);
  app.get('/auth/code/login', csrfProtection, addCsrfGlobal, authCode.login);
  app.post(
    '/auth/code/login',
    csrfProtection,
    uniqueCodeBruteForce,
    logMw.logPostUniqueCode,
    authCode.postLogin
  );

  /**
   * Register extra info;
   * In case client specifies required fields
   */

  /**
   * Logout (all types :))
   */
  app.get('/logout', clientMw.withOne, authLocal.logout);

  /**
   * Show account, add client, but not obligated
   */
  app.use('/user', [clientMw.withOne, currentClientAuthMw, authMw.check]);
  app.get(
    '/account',
    clientMw.withOne,
    currentClientAuthMw,
    authMw.check,
    csrfProtection,
    addCsrfGlobal,
    userController.account
  );
  app.post(
    '/account',
    clientMw.withOne,
    currentClientAuthMw,
    authMw.check,
    csrfProtection,
    addCsrfGlobal,
    userMw.validateUser,
    userController.postAccount
  );
  app.post(
    '/password',
    clientMw.withOne,
    currentClientAuthMw,
    authMw.check,
    csrfProtection,
    addCsrfGlobal,
    userMw.validatePassword,
    userController.postAccount
  );

  app.use('/auth/required-fields', [
    authMw.check,
    clientMw.withOne,
    currentClientAuthMw,
  ]);
  app.get(
    '/auth/required-fields',
    clientMw.withOne,
    csrfProtection,
    addCsrfGlobal,
    authRequiredFields.index
  );
  app.post(
    '/auth/required-fields',
    clientMw.withOne,
    csrfProtection,
    addCsrfGlobal,
    authRequiredFields.post
  );

  app.use('/auth/two-factor', [authMw.check, clientMw.withOne]);
  app.get(
    '/auth/two-factor',
    clientMw.withOne,
    csrfProtection,
    addCsrfGlobal,
    authTwoFactor.index
  );
  app.post(
    '/auth/two-factor',
    clientMw.withOne,
    csrfProtection,
    addCsrfGlobal,
    twoFactorLimiter,
    authTwoFactor.post
  );
  app.get(
    '/auth/two-factor/configure',
    clientMw.withOne,
    csrfProtection,
    addCsrfGlobal,
    authTwoFactor.configure
  );
  app.post(
    '/auth/two-factor/configure',
    clientMw.withOne,
    csrfProtection,
    addCsrfGlobal,
    authTwoFactor.configurePost
  );

  app.use('/dialog', [bruteForce.global]);

  app.get(
    '/dialog/authorize',
    clientMw.withOne,
    clientMw.checkOAuthClientMatchesCurrentClient,
    currentClientAuthMw,
    authMw.check,
    endCodeOnlySessionForOtherClients,
    userMw.withRoleForClient,
    clientMw.checkRequiredUserFields,
    clientMw.check2FA,
    clientMw.checkPhonenumberAuth(),
    clientMw.checkUniqueCodeAuth((req, res) => {
      return res.redirect('/login?clientId=' + req.query.client_id);
    }),
    oauth2Controller.authorization
  );

  app.post(
    '/dialog/authorize/decision',
    clientMw.withOne,
    clientMw.checkOAuthClientMatchesCurrentClient,
    currentClientAuthMw,
    authMw.check,
    userMw.withRoleForClient,
    clientMw.checkPhonenumberAuth(),
    clientMw.checkUniqueCodeAuth(),
    clientMw.check2FA,
    bruteForce.global,
    oauth2Controller.decision
  );
  app.post('/oauth/token', oauth2Controller.token);
  app.get('/oauth/token', oauth2Controller.token);

  app.get(
    '/api/userinfo',
    passport.authenticate('bearer', { session: false }),
    clientMw.withOne,
    clientMw.checkIfAccessTokenBelongToCurrentClient,
    currentClientAuthMw,
    userMw.withRoleForClient,
    clientMw.checkPhonenumberAuth(),
    clientMw.checkUniqueCodeAuth(),
    userController.info
  );

  // Mimicking google's token info endpoint from
  // https://developers.google.com/accounts/docs/OAuth2UserAgent#validatetoken
  app.get('/api/tokeninfo', tokenController.info);

  // Mimicking google's token revoke endpoint from
  // https://developers.google.com/identity/protocols/OAuth2WebServer
  app.get('/api/revoke', tokenController.revoke);

  require('./adminApi')(app);

  // Handle 404
  app.use(function (req, res) {
    res.status(404).render('errors/404');
  });

  // Handle errors
  app.use(async function (err, req, res, next) {
    // Return a 404 for when no client ID has been set, this is not a server error
    if (
      err &&
      err.message &&
      err.message.match(/^No Client ID is set for login/)
    ) {
      return res.status(404).render('errors/404');
    }
    // een deserialize error betekent een data fout; daar hoef je een gebruiker niet mee te belasten
    if (err && err.message && err.message.match(/^Error in deserializeUser/)) {
      console.log(
        `[${new Date().toISOString()}][auth] deserialize error: ${err.message}`
      );
      try {
        await clientAuth.destroySession(req);
      } catch (destroyErr) {
        console.error(
          `[${new Date().toISOString()}][auth] session destroy failed: ${destroyErr?.message || destroyErr}`
        );
      }
      let querystring = '?';
      if (req.query.clientId) querystring += `&clientId=${req.query.clientId}`;
      if (req.query.client_id)
        querystring += `&client_id=${req.query.client_id}`;
      if (req.query.redirectUrl)
        querystring += `&redirectUrl=${encodeURIComponent(
          req.query.redirectUrl
        )}`;
      if (req.query.redirect_uri)
        querystring += `&redirect_uri=${encodeURIComponent(
          req.query.redirect_uri
        )}`;
      if (req.query.token) querystring += `&token=${req.query.token}`;
      if (req.query.access_token)
        querystring += `&access_token=${req.query.access_token}`;
      return res.redirect('/logout' + querystring);
    }
    console.log(
      `[${new Date().toISOString()}][auth] unhandled error: ${req.method} ${req.originalUrl?.substring(0, 80)} clientId=${req.client?.id || 'unknown'} error=${err?.message || err}`
    );
    res.status(500).render('errors/500');
  });
};
