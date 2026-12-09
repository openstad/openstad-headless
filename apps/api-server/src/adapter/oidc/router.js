const config = require('config');
const express = require('express');
const createError = require('http-errors');
const jwt = require('jsonwebtoken');
const Sequelize = require('sequelize');
const db = require('../../db');
const { revoke } = require('../../util/login-revocation');
const service = require('./service');
const isRedirectAllowed = require('../../services/isRedirectAllowed');
const prefillAllowedDomains = require('../../services/prefillAllowedDomains');
const sessionDuration = require('../../util/session-duration');
const loginCodeService = require('../../services/login-code');

let router = express.Router({ mergeParams: true });

// TODO: paths should be auto-configured through server://.well-known/openid-configuration

// ----------------------------------------------------------------------------------------------------
// connect a user from an external auth server to the api

router
  .route('(/project/:projectId)?/connect-user')
  .post(async function (req, res, next) {
    try {
      let iss = req.body.iss;
      if (iss !== req.authConfig.serverUrl) throw Error('Unknown auth server');

      let accessToken = req.body.access_token;
      if (
        !service.isTokenBoundToClient({
          authConfig: req.authConfig,
          accessToken,
        })
      )
        throw createError(403, 'Access token was not issued to this client');
      let mappedUserData = await service.fetchUserData({
        authConfig: req.authConfig,
        accessToken: accessToken,
      });

      let openStadUser = await db.User.findOne({
        where: {
          [Sequelize.Op.and]: [
            { projectId: req.params.projectId },
            {
              idpUser: {
                identifier: mappedUserData.idpUser.identifier,
                provider: mappedUserData.idpUser.provider,
              },
            },
          ],
        },
      });

      if (!openStadUser && !req.project?.config?.users?.canCreateNewUsers)
        throw createError(
          403,
          'Users mogen niet aangemaakt worden op deze project'
        );

      openStadUser = await db.User.upsert({
        ...mappedUserData,
        id: openStadUser && openStadUser.id,
        projectId: req.params.projectId,
        email: mappedUserData.email,
        idpUser: mappedUserData.idpUser,
        lastLogin: new Date(),
      });

      if (Array.isArray(openStadUser)) openStadUser = openStadUser[0];

      // TODO: iss moet gecontroleerd
      jwt.sign(
        { userId: openStadUser.id, authProvider: req.authConfig.provider },
        config.auth['jwtSecret'],
        {
          expiresIn: sessionDuration.getJwtExpiresInForRole(openStadUser.role),
        },
        (err, token) => {
          if (err) return next(err);
          const response = { jwt: token };
          if (sessionDuration.shouldExpireOnClose(openStadUser.role)) {
            response.expireOnClose = true;
          }
          return res.json(response);
        }
      );
    } catch (err) {
      console.log(err);
      return next(err);
    }
  });

// ----------------------------------------------------------------------------------------------------
// login
router
  .route('(/project/:projectId)?/login')
  .get(async function (req, res, next) {
    // logout first?
    if (!req.query.forceNewLogin) return next();

    // Check if redirect domain is allowed
    if (
      req.query.redirectUri &&
      req.project.id &&
      (await isRedirectAllowed(req.project.id, req.query.redirectUri))
    ) {
      let baseUrl = config.url;
      let backToHereUrl =
        baseUrl +
        '/auth/project/' +
        req.project.id +
        '/login?useAuth=' +
        req.authConfig.provider +
        '&redirectUri=' +
        encodeURIComponent(req.query.redirectUri);
      backToHereUrl = encodeURIComponent(backToHereUrl);
      let url =
        baseUrl +
        '/auth/project/' +
        req.project.id +
        '/logout?redirectUri=' +
        backToHereUrl;
      return res.redirect(url);
    } else if (req.query.redirectUri) {
      return next(createError(403, 'redirectUri not found in allowlist.'));
    }
    return next();
  })
  .get(async function (req, res, next) {
    // Check if redirect domain is allowed
    if (
      req.query.redirectUri &&
      req.project.id &&
      (await isRedirectAllowed(req.project.id, req.query.redirectUri))
    ) {
      let url = req.authConfig.serverUrl + req.authConfig.serverLoginPath;
      url = url.replace(/\[\[clientId\]\]/, req.authConfig.clientId);
      url = url.replace(
        /\[\[redirectUri\]\]/,
        encodeURIComponent(
          config.url +
            '/auth/project/' +
            req.project.id +
            '/digest-login?useAuth=' +
            req.authConfig.provider +
            '&returnTo=' +
            req.query.redirectUri
        )
      );
      res.redirect(url);
    } else if (req.query.redirectUri) {
      return next(createError(403, 'redirectUri not found in allowlist.'));
    }
    return next();
  });

// ----------------------------------------------------------------------------------------------------
// digest

router
  .route('(/project/:projectId)?/digest-login')
  .get(function (req, res, next) {
    // get accesstoken for code
    let code = req.query.code;
    if (!code) throw createError(403, 'Je bent niet ingelogd');

    let url = req.authConfig.serverUrl + req.authConfig.serverExchangeCodePath;

    let data = {
      client_id: req.authConfig.clientId,
      client_secret: req.authConfig.clientSecret,
      code: code,
      grant_type: 'authorization_code',
    };

    let contentType =
      req.authConfig.serverExchangeContentType || 'application/json';
    if (contentType == 'application/x-www-form-urlencoded')
      data = `client_id=${encodeURIComponent(
        req.authConfig.clientId
      )}&client_secret=${encodeURIComponent(
        req.authConfig.clientSecret
      )}&code=${encodeURIComponent(
        code
      )}&grant_type=authorization_code&redirect_uri=${encodeURIComponent(
        config.url +
          '/auth/project/' +
          req.project.id +
          '/digest-login?useAuth=' +
          req.authConfig.provider +
          '&returnTo=' +
          req.query.returnTo
      )}`;

    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': contentType,
      },
      body: data,
    })
      .then((response) => {
        if (!response.ok) throw Error(response);
        return response.json();
      })
      .then((json) => {
        let accessToken = json.access_token;
        if (!accessToken)
          return next(
            createError(403, 'Inloggen niet gelukt: geen accessToken')
          );

        req.userAccessToken = accessToken;
        return next();
      })
      .catch((err) => {
        console.log(err);
        return next(createError(401, 'Login niet gelukt'));
      });
  })
  .get(async function (req, res, next) {
    try {
      // get userdata from auth server
      req.userData = await service.fetchUserData({
        authConfig: req.authConfig,
        accessToken: req.userAccessToken,
      });
    } catch (err) {
      return next(createError(401, 'Login niet gelukt'));
    }
    return next();
  })
  .get(function (req, res, next) {
    req.userData.projectId = req.project.id; // todo: ik weet nog niet waar dit moet
    let data = req.userData;

    // if user has same projectId and userId
    // rows are duplicate for a user
    let where = {
      where: Sequelize.and(
        {
          idpUser: {
            identifier: data.idpUser.identifier,
            provider: data.idpUser.provider,
          },
        },
        { projectId: data.projectId }
      ),
    };

    // find or create the user
    db.User.findAll(where)
      .then((result) => {
        if (result && result.length > 1)
          return next(createError(403, 'Meerdere users gevonden'));
        if (result && result.length == 1) {
          // user found; update and use
          let user = result[0];

          user
            .update(data)
            .then(() => {
              req.userData.id = user.id;
              return next();
            })
            .catch((e) => {
              req.userData.id = user.id;
              return next();
            });
        } else {
          // user not found; create
          if (!req.project.config.users.canCreateNewUsers)
            return next(
              createError(
                403,
                'Users mogen niet aangemaakt worden op deze project'
              )
            );

          data.complete = true;

          db.User.create(data)
            .then((result) => {
              req.userData.id = result.id;
              return next();
            })
            .catch((err) => {
              //console.log('OAUTH DIGEST - CREATE USER ERROR');
              next(err);
            });
        }
      })
      .catch(next);
  })
  .get(async function (req, res, next) {
    const isSafeRedirectUrl = (url, allowedDomains) => {
      allowedDomains = prefillAllowedDomains(
        allowedDomains || [],
        req.project?.url
      );

      let redirectUrlHost = '';
      try {
        const parsedUrl = new URL(url);

        return (
          allowedDomains.includes(parsedUrl.host) &&
          parsedUrl.protocol === 'https:'
        );
      } catch (err) {
        return false;
      }
    };

    const allowedDomains = req.project?.config?.allowedDomains || [];

    const afterLoginRedirect = req.authConfig?.afterLoginRedirectUri || '';

    let returnTo = String(afterLoginRedirect);

    if (isSafeRedirectUrl(req.query.returnTo, allowedDomains)) {
      returnTo = String(req.query.returnTo);
    }

    let redirectUrl = returnTo.includes('[[jwt]]')
      ? returnTo
      : returnTo +
        (returnTo.includes('?') ? '&' : '?') +
        'openstadlogintoken=[[jwt]]';

    if (!isSafeRedirectUrl(redirectUrl, allowedDomains)) {
      return res.status(500).json({ status: 'Redirect domain not allowed' });
    }

    // Hand over a one-time login code instead of the session jwt, as the openstad adapter does.
    const expireOnClose = sessionDuration.shouldExpireOnClose(
      req.userData.role
    );
    let code;
    try {
      code = await loginCodeService.createLoginCode({
        projectId: req.project.id,
        userId: req.userData.id,
        authProvider: req.authConfig.provider,
        jwtExpiresIn: sessionDuration.getJwtExpiresInForRole(req.userData.role),
        expireOnClose,
      });
    } catch (err) {
      return next(err);
    }
    redirectUrl = redirectUrl.split('[[jwt]]').join(code);
    if (expireOnClose) {
      redirectUrl +=
        (redirectUrl.includes('?') ? '&' : '?') + 'expireOnClose=1';
    }

    // Revalidate redirectUrl after modification
    if (isSafeRedirectUrl(redirectUrl, allowedDomains)) {
      return res.redirect(redirectUrl);
    } else {
      return res.status(500).json({ status: 'Redirect domain not allowed' });
    }
  });

// ----------------------------------------------------------------------------------------------------
// logout

router
  .route('(/project/:projectId)?/logout')
  .get(function (req, res, next) {
    return next();
  })
  .get(async function (req, res, next) {
    // api user
    if (req.user && req.user.id > 1) {
      let idpUser = req.user.idpUser;
      delete idpUser.accesstoken;
      await req.user.update({
        idpUser,
      });
      // invalidate the session jwts of this login; admin project logins are exempt like in logout-everywhere
      if (
        idpUser.identifier &&
        String(req.user.projectId) !== String(config.admin.projectId)
      ) {
        await revoke({
          db,
          provider: idpUser.provider,
          identifier: idpUser.identifier,
        });
      }
    }
    return next();
  })
  .get(async function (req, res, next) {
    // redirect to logout server
    if (req.authConfig.serverLogoutPath) {
      let url = req.authConfig.serverUrl + req.authConfig.serverLogoutPath;
      url = url.replace(/\[\[clientId\]\]/, req.authConfig.clientId); // todo dezde oet denk ik naar authconfig middleware
      if (req.query.redirectUri) {
        url = `${url}&redirectUrl=${encodeURIComponent(req.query.redirectUri)}`;
      }
      return res.redirect(url);
    }

    // Check if redirect domain is allowed
    if (
      req.query.redirectUri &&
      req.project.id &&
      (await isRedirectAllowed(req.project.id, req.query.redirectUri))
    ) {
      return res.redirect(req.query.redirectUri);
    } else if (req.query.redirectUri) {
      return next(createError(403, 'redirectUri not found in allowlist.'));
    }
    return res.json({ logout: 'success' });
  });

// ----------------------------------------------------------------------------------------------------
// TAF

module.exports = router;
