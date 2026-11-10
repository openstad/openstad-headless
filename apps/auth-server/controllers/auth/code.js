const authType = 'UniqueCode';

const passport = require('passport');
const bcrypt = require('bcrypt');
const saltRounds = 10;
const hat = require('hat');
const login = require('connect-ensure-login');
const db = require('../../db');
const tokenUrl = require('../../services/tokenUrl');
const emailService = require('../../services/email');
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
// client it was issued for
exports.consumePrivilegedCode = (req, user, userRole) => {
  if (!privilegedRoles.includes(userRole?.role?.name)) {
    return Promise.resolve();
  }
  return db.UniqueCode.destroy({
    where: {
      code: req.body.unique_code || req.query.unique_code,
      userId: user.id,
    },
  });
};

exports.postLogin = (req, res, next) => {
  const config = req.client.config ? req.client.config : {};
  const configAuthType =
    config.authTypes && config.authTypes[authType]
      ? config.authTypes[authType]
      : {};

  passport.authenticate(
    'uniqueCode',
    { session: false },
    function (err, user, info) {
      // Redirect if it fails to the original auth screen
      if (!user) {
        logAuthEvent(req, 'login_failed', {
          data: { method: 'uniqueCode' },
        });
        req.flash('error', {
          msg: configAuthType.errorMessage || authCodeConfig.errorMessage,
        });
        const redirectUrl = req.redirectUri
          ? req.redirectUri
          : req.client.redirectUrl;
        if (!redirectUrl)
          return next(
            new Error(
              'No redirect_uri provided and no default redirectUrl configured for this client'
            )
          );
        return res.redirect(
          `${authCodeConfig.loginUrl}?redirect_uri=${encodeURIComponent(
            redirectUrl
          )}&response_type=code&client_id=${req.client.clientId}&scope=offline`
        );
      }

      req.logIn(user, function (err) {
        if (err) {
          return next(err);
        }

        const redirectToAuthorize = () => {
          req.brute.resetKey(req.bruteKey);
          logAuthEvent(req, 'login', {
            data: { method: 'uniqueCode' },
          });
          const redirectUrl = req.redirectUri
            ? req.redirectUri
            : req.client.redirectUrl;
          if (!redirectUrl)
            return next(
              new Error(
                'No redirect_uri provided and no default redirectUrl configured for this client'
              )
            );
          // Redirect if it succeeds to authorize screen
          const authorizeUrl = `/dialog/authorize?redirect_uri=${encodeURIComponent(
            redirectUrl
          )}&response_type=code&client_id=${req.client.clientId}&scope=offline`;
          return res.redirect(authorizeUrl);
        };

        db.UserRole.findOne({
          where: {
            clientId: req.client.id,
            userId: user.id,
          },
        }).then((userRole) => {
          const initializeClientContext = () =>
            clientAuth
              .initializeClientAuth(req.session, req.client, user, {
                authType,
                twoFactorValid: false,
              })
              .then(() => clientAuth.saveSession(req.session));

          if (userRole) {
            exports
              .consumePrivilegedCode(req, user, userRole)
              .then(() => initializeClientContext())
              .then(() => redirectToAuthorize())
              .catch(next);
          } else {
            const defaultRoleId = req.client.config.defaultRoleId
              ? req.client.config.defaultRoleId
              : authCodeConfig.defaultRoleId;
            db.UserRole.create({
              clientId: req.client.id,
              roleId: defaultRoleId,
              userId: user.id,
            })
              .then(() => {
                return initializeClientContext();
              })
              .then(() => {
                redirectToAuthorize();
              })
              .catch((err) => {
                next(err);
              });
          }
        });
      });
    }
  )(req, res, next);
};
