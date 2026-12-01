const authType = 'Anonymous';
const db = require('../../db');
const passport = require('passport');
const bcrypt = require('bcrypt');
const saltRounds = 10;
const hat = require('hat');
const login = require('connect-ensure-login');
const tokenUrl = require('../../services/tokenUrl');
const { resolveDefaultRoleId } = require('../../config/auth');
const authAnonymousConfig = require('../../config/auth').get(authType);
const url = require('url');
const clientAuth = require('../../utils/clientAuth');
const { logAuthEvent } = require('../../middleware/auditLog');

exports.login = (req, res, next) => {
  /**
   * create a new anoymous user
   */

  let queryString = url.parse(req.url).query;

  // catch users that have cookies turned off
  req.session.createAnonymousUser = true;
  res.redirect('/auth/anonymous/register?' + queryString);
};

exports.register = (req, res, next) => {
  if (
    req.client &&
    req.client.config.users &&
    req.client.config.users &&
    req.client.config.users.canCreateNewUsers === false
  ) {
    req.flash('error', { msg: 'Cannot create new users' });
    return res.redirect(
      `/auth/anonymous/info?clientId=${req.client.clientId}&redirect_uri=${req.redirectUri ? encodeURIComponent(req.redirectUri) : ''}`
    );
  }

  if (!req.session.createAnonymousUser) {
    req.flash('error', { msg: 'Cookies zijn onmisbaar op deze site' });
    return res.redirect(
      `/auth/anonymous/info?clientId=${req.client.clientId}&redirect_uri=${req.redirectUri ? encodeURIComponent(req.redirectUri) : ''}`
    );
  } else {
    req.session.createAnonymousUser = false;

    // Never take an e-mail from the request: it would be unverified
    db.User.create({})
      .then((user) => {
        if (!user) {
          req.flash('error', { msg: authAnonymousConfig.errorMessage });
          return res.redirect(
            `/auth/anonymous/info?clientId=${req.client.clientId}&redirect_uri=${req.redirectUri ? encodeURIComponent(req.redirectUri) : ''}`
          );
        }

        req.user = user;

        clientAuth.loginWithFreshSession(req, user, function (err) {
          if (err) {
            return next(err);
          }

          const ip =
            req.headers['x-forwarded-for'] || req.connection.remoteAddress;

          const values = {
            method: 'post',
            name: 'Anonymous',
            value: '',
            userId: user.id,
            clientId: req.client.id,
            ip: ip,
          };

          if (!req.redirectUri)
            return next(
              new Error(
                'No redirect_uri provided and no default redirectUrl configured for this client'
              )
            );
          const authorizeUrl = `/dialog/authorize?redirect_uri=${encodeURIComponent(
            req.redirectUri
          )}&response_type=code&client_id=${req.client.clientId}&scope=offline`;

          logAuthEvent(req, 'register', {
            userId: user.id,
            data: { method: 'anonymous' },
          });

          try {
            const defaultRoleId = resolveDefaultRoleId(
              req.client,
              authAnonymousConfig.defaultRoleId
            );
            db.UserRole.create({
              clientId: req.client.id,
              roleId: defaultRoleId,
              userId: user.id,
            })
              .then(() =>
                clientAuth.initializeClientAuth(req.session, req.client, user, {
                  authType,
                  twoFactorValid: false,
                })
              )
              .then(() => clientAuth.saveSession(req.session))
              .then(() => db.ActionLog.create(values))
              .then(() => {
                return res.redirect(authorizeUrl);
              })
              .catch((err) => {
                return res.redirect(authorizeUrl);
              });
          } catch (e) {
            return res.redirect(authorizeUrl);
          }
        });
      })
      .catch((err) => {
        console.log('===> err', err);
        req.flash('error', { msg: 'Inloggen is niet gelukt' });
        return res.redirect(
          `/auth/anonymous/info?clientId=${req.client.clientId}`
        );
      });
  }
};

exports.info = (req, res, next) => {
  res.render('auth/anonymous/info', {
    loginUrl: authAnonymousConfig.loginUrl,
    clientId: req.client.clientId,
    // Only pass the fields the views use; never put the full client
    // record (contains config and secret) in the template scope.
    client: {
      name: req.client.name,
      clientId: req.client.clientId,
    },
  });
};
