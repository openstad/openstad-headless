const authType = 'UniqueCode';

const passport = require('passport');
const bcrypt = require('bcrypt');
const saltRounds = 10;
const hat = require('hat');
const login = require('connect-ensure-login');
const db = require('../../db');
const tokenUrl = require('../../services/tokenUrl');
const emailService = require('../../services/email');
const { resolveDefaultRoleId } = require('../../config/auth');
const authCodeConfig = require('../../config/auth').get(authType);
const clientAuth = require('../../utils/clientAuth');
const interpolate = require('../../utils/interpolate');
const sanitize = require('../../utils/sanitize');
const { logAuthEvent } = require('../../middleware/auditLog');
const { privilegedRoles } = require('../../config/roles');

exports.login = (req, res, next) => {
  const config = req.client.config ? req.client.config : {};
  const backUrl = config && config.backUrl ? config.backUrl : false;
  const configAuthType =
    config.authTypes && config.authTypes[authType]
      ? config.authTypes[authType]
      : {};
  const vars = { clientEmail: config.contactEmail || '' };

  res.render('auth/code/login', {
    client: sanitize.client(req.client),
    clientId: sanitize.plainText(req.client.clientId),
    title: sanitize.plainText(configAuthType.title || authCodeConfig.title),
    description: sanitize.plainText(
      configAuthType.description || authCodeConfig.description
    ),
    label: sanitize.plainText(configAuthType.label || authCodeConfig.label),
    helpText: sanitize.safeTags(
      interpolate(configAuthType.helpText || authCodeConfig.helpText, vars)
    ),
    buttonText: sanitize.plainText(
      configAuthType.buttonText || authCodeConfig.buttonText
    ),
    displaySidebar: !!(
      configAuthType.displaySidebar || authCodeConfig.displaySidebar
    ),
    backUrl: authCodeConfig.displayBackbutton
      ? sanitize.plainText(backUrl)
      : false,
    redirect_uri: req.redirectUri ? encodeURIComponent(req.redirectUri) : '',
  });
};

// A code that logs in a privileged user is a one-time credential, on every
// client it was issued for. Resolves false when a concurrent login already
// consumed it, so only one request can win the code.
exports.consumePrivilegedCode = (req, user, userRole) => {
  if (!privilegedRoles.includes(userRole?.role?.name)) {
    return Promise.resolve(true);
  }
  return db.UniqueCode.destroy({
    where: {
      code: req.body.unique_code || req.query.unique_code,
      userId: user.id,
    },
  }).then((destroyedCount) => destroyedCount > 0);
};

exports.postLogin = (req, res, next) => {
  const config = req.client.config ? req.client.config : {};
  const configAuthType =
    config.authTypes && config.authTypes[authType]
      ? config.authTypes[authType]
      : {};

  const getRedirectUrl = () =>
    req.redirectUri ? req.redirectUri : req.client.redirectUrl;

  const missingRedirectUrlError = () =>
    new Error(
      'No redirect_uri provided and no default redirectUrl configured for this client'
    );

  // Redirect if it fails to the original auth screen
  const redirectToLogin = () => {
    logAuthEvent(req, 'login_failed', {
      data: { method: 'uniqueCode' },
    });
    req.flash('error', {
      msg: configAuthType.errorMessage || authCodeConfig.errorMessage,
    });
    const redirectUrl = getRedirectUrl();
    if (!redirectUrl) return next(missingRedirectUrlError());
    return res.redirect(
      `${authCodeConfig.loginUrl}?redirect_uri=${encodeURIComponent(
        redirectUrl
      )}&response_type=code&client_id=${req.client.clientId}&scope=offline`
    );
  };

  const redirectToAuthorize = () => {
    req.brute.resetKey(req.bruteKey);
    logAuthEvent(req, 'login', {
      data: { method: 'uniqueCode' },
    });
    const redirectUrl = getRedirectUrl();
    if (!redirectUrl) return next(missingRedirectUrlError());
    // Redirect if it succeeds to authorize screen
    const authorizeUrl = `/dialog/authorize?redirect_uri=${encodeURIComponent(
      redirectUrl
    )}&response_type=code&client_id=${req.client.clientId}&scope=offline`;
    return res.redirect(authorizeUrl);
  };

  passport.authenticate(
    'uniqueCode',
    { session: false },
    function (err, user, info) {
      if (!user) {
        return redirectToLogin();
      }

      const initializeClientContext = () =>
        clientAuth
          .initializeClientAuth(req.session, req.client, user, {
            authType,
            twoFactorValid: false,
          })
          .then(() => clientAuth.saveSession(req.session));

      const logIn = () =>
        new Promise((resolve, reject) =>
          clientAuth.loginWithFreshSession(req, user, (err) =>
            err ? reject(err) : resolve()
          )
        );

      // Consume the code before the session is logged in, so the request that
      // loses the race never gets an authenticated session
      db.UserRole.findOne({
        where: {
          clientId: req.client.id,
          userId: user.id,
        },
      })
        .then((userRole) => {
          if (userRole) {
            return exports
              .consumePrivilegedCode(req, user, userRole)
              .then((consumed) => {
                if (!consumed) return redirectToLogin();
                return logIn()
                  .then(() => initializeClientContext())
                  .then(() => redirectToAuthorize());
              });
          }

          const defaultRoleId = resolveDefaultRoleId(
            req.client,
            authCodeConfig.defaultRoleId
          );
          return db.UserRole.create({
            clientId: req.client.id,
            roleId: defaultRoleId,
            userId: user.id,
          })
            .then(() => logIn())
            .then(() => initializeClientContext())
            .then(() => redirectToAuthorize());
        })
        .catch(next);
    }
  )(req, res, next);
};
