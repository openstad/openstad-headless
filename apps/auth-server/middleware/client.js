const db = require('../db');

const randomToken = require('../utils/randomToken');
const privilegedRoles = require('../config/roles').privilegedRoles;
const defaultRole = require('../config/roles').defaultRole;
const getClientIdFromRequest = require('../utils/getClientIdFromRequest');
const configAuthTypes = require('../config/auth.js').types;
const configAdminTypes = require('../config/auth.js').adminTypes;
const clientAuth = require('../utils/clientAuth');
const { validateRedirectUri } = require('../utils/redirectUri');
const { codeExistsForClient } = require('./access-code');

exports.withAll = (req, res, next) => {
  db.Client.findAll()
    .then((clients) => {
      req.clients = clients;
      next();
    })
    .catch((err) => {
      next(err);
    });
};

exports.withOne = async (req, res, next) => {
  let clientId = getClientIdFromRequest(req);

  if (!clientId) {
    // TODO: why is this not part of getClientIdFromRequest
    clientId = req.query.client_id;
  }

  if (!clientId) {
    // TODO: why is this not part of getClientIdFromRequest
    clientId = req.params.clientId;
  }

  if (!clientId) return next(new Error('No Client ID is set for login'));

  let scope = [];
  let where = { clientId: clientId };

  if (req.query.withUserRoles) {
    scope.push({ method: ['includeUserRoles', req.query.excludingRoles] });
  }

  try {
    let client = await db.Client.scope(scope).findOne({ where });

    if (client) {
      req.client = client;

      try {
        req.redirectUri =
          validateRedirectUri(req.query.redirect_uri, client) || '';
      } catch (err) {
        return next(err);
      }

      const clientConfig = req.client.config;
      const clientConfigStyling = clientConfig.styling
        ? clientConfig.styling
        : {};

      res.locals.clientProjectUrl = clientConfig.projectUrl;
      res.locals.clientEmail = clientConfig.contactEmail;
      res.locals.clientDisclaimerUrl = clientConfig.clientDisclaimerUrl;
      res.locals.clientDisclaimerText = clientConfig.clientDisclaimerText;
      res.locals.clientStylesheets = clientConfig.clientStylesheets;

      //if logo isset in config overwrite the .env logo
      if (clientConfigStyling && clientConfigStyling.logo) {
        res.locals.logo = clientConfigStyling.logo;
      }

      if (clientConfigStyling && clientConfigStyling.favicon) {
        res.locals.favicon = clientConfigStyling.favicon;
      }

      if (clientConfigStyling && clientConfigStyling.inlineCSS) {
        res.locals.inlineCSS = clientConfigStyling.inlineCSS;
      }

      if (
        clientConfig.displayClientName ||
        (clientConfig.displayClientName === 'undefined' &&
          process.env.DISPLAY_CLIENT_NAME === 'yes')
      ) {
        res.locals.displayClientName = true;
      }

      return next();
    } else {
      return next(new Error('No Client found for clientID'));
    }
  } catch (err) {
    return next(err);
  }
};

/**
 * Add the login option
 */
exports.setAuthType = (authType) => {
  return (req, res, next) => {
    req.authType = authType;
    next();
  };
};

exports.validate = (req, res, next) => {
  let authTypes = req.client.authTypes || [];
  authTypes = authTypes.map((authType) => {
    let configAuthType = configAuthTypes.find((type) => type.key === authType);
    return configAuthType;
  });

  // only /admin in the end should work
  if (req.params.priviligedRoute && req.params.priviligedRoute !== 'admin') {
    throw new Error('Priviliged route is not properly set');
  }

  const allowedType =
    authTypes && authTypes.length > 0
      ? authTypes.find((option) => option.key === req.authType)
      : false;

  let isPriviligedRoute = req.params.priviligedRoute === 'admin';

  if (!isPriviligedRoute) {
    isPriviligedRoute = req?.query?.priviligedRoute === 'admin' || false;
  }

  /**
   * Check if any login options are defined for the client, otherwise error!
   */
  if (!authTypes) {
    throw new Error('No auth types selected');
  }

  // The privileged route only opens the admin login methods, never the others
  const isAdminType = configAdminTypes.some(
    (type) => type.key === req.authType
  );

  /**
   * Check if auth type is allowed for client, on display and on submission
   */
  if (!(isPriviligedRoute && isAdminType) && !allowedType) {
    throw new Error('Auth types not allowed');
  }

  next();
};

// this is an extra check to make sure a users has authenticated with an access token
// otherwise a user can access with another acces token
// not mega disaster since role is still checked
// but this is mainly an issue when members on one site can login with email
// yet on another site sms is required
// we still have checks to ensure that, but this is an extra security check on that
// in future it would be great to add something like "user requirements" to  a site
exports.checkIfAccessTokenBelongToCurrentClient = (req, res, next) => {
  const tokenClientId = req.authInfo?.clientID;

  if (
    tokenClientId == null ||
    !req.client ||
    Number(tokenClientId) !== Number(req.client.id)
  ) {
    return res.status(401).json({ error: 'invalid_token' });
  }

  return next();
};

// The per-client gates run against req.client (resolved from clientId first), while
// oauth2orize issues the code for client_id; both must refer to the same client.
exports.checkOAuthClientMatchesCurrentClient = (req, res, next) => {
  const oauthClientId = req.query?.client_id;

  if (
    oauthClientId !== undefined &&
    (!req.client || oauthClientId !== req.client.clientId)
  ) {
    return res.status(400).json({ error: 'invalid_client' });
  }

  return next();
};

exports.checkUniqueCodeAuth = (errorCallback) => {
  //validate code auth type
  return (req, res, next) => {
    const authTypes = req.client.authTypes || [];

    // if UniqueCode is the only authentication method, enforce that the user has a valid unique code.
    // when other auth types are also active, users may log in via those providers instead.
    if (authTypes.length === 1 && authTypes.indexOf('UniqueCode') !== -1) {
      db.UniqueCode.findOne({
        where: { clientId: req.client.id, userId: req.user.id },
      })
        .then((codeResponse) => {
          const userHasPrivilegedRole =
            privilegedRoles.indexOf(req.user.role) > -1;

          // if uniquecode exists or user has priviliged role
          if (codeResponse || userHasPrivilegedRole) {
            next();
          } else {
            throw new Error('Not validated with Unique Code');
          }
        })
        .catch((error) => {
          console.log(
            `[${new Date().toISOString()}][auth] unique code validation failed: clientId=${req.client?.id || 'unknown'} error=${error?.message}`
          );

          if (errorCallback) {
            try {
              errorCallback(req, res, next);
            } catch (err) {
              next(err);
            }
          } else {
            next(error);
          }
        });
    } else {
      next();
    }
  };
};

exports.checkPhonenumberAuth = (errorCallback) => {
  //validate code auth type
  return (req, res, next) => {
    const authTypes = req.client.authTypes || [];

    // if Phonenumber is the configured authentication method, enforce that the user has a confirmed phone number.
    if (authTypes.indexOf('Phonenumber') !== -1) {
      const userHasPrivilegedRole = privilegedRoles.indexOf(req.user.role) > -1;

      // if phonenumber is validated or user has priviliged role
      // we check for this method if a phone number is validated
      // this could theoretically mean a user connects an email to their account
      // and is able to use session login with e-mail from other client to this client
      // (this is done by going directly to the authorize url, the user then has an active session, and as long as that role isset the user is logged in)
      // currently all checks are done on requirements of a user: "email exists", "unique code is connected" "phoneNumber is confirmed" etc.
      // but this is acceptable in current use cas

      if (req.user.phoneNumberConfirmed || userHasPrivilegedRole) {
        next();
      } else {
        throw new Error('Not validated with Phone number');
      }
    } else {
      next();
    }
  };
};

/**
 * Check if 2FA is required and for what roles
 */
const twoFactorScreenUrl = (req) =>
  `/auth/two-factor?clientId=${
    req.client.clientId
  }&redirect_uri=${req.redirectUri ? encodeURIComponent(req.redirectUri) : ''}`;

exports.check2FA = (req, res, next) => {
  const twoFactorRoles = req.client.twoFactorRoles;
  const twoFactorValid = req.currentClientAuth?.twoFactorValid;

  if (req.currentClientAuth?.twoFactorRequired && !twoFactorValid) {
    return res.redirect(twoFactorScreenUrl(req));
  }

  // if no role is present, assume default role
  const userRole = req.currentClientRole || req.user.role || defaultRole;

  /**
   * In case no 2factor roles are defined all is good and check is passed
   */
  if (!twoFactorRoles) {
    return next();
  }

  /**
   * In case 2factor roles are defined but the user doesn't fall into the role, all is good and check is passed
   * This is because in most cases only moderators, admin etc. are asked for 2fa, normal users not
   * So opposite of most security practices 2FA is trickle up instead of trickle down
   */
  if (twoFactorRoles && !twoFactorRoles.includes(userRole)) {
    return next();
  }

  // check two factor is validated otherwise send to 2factor screen
  if (twoFactorRoles && twoFactorRoles.includes(userRole) && twoFactorValid) {
    return next();
  } else if (
    twoFactorRoles &&
    twoFactorRoles.includes(userRole) &&
    !twoFactorValid
  ) {
    return res.redirect(twoFactorScreenUrl(req));
  }

  try {
    throw new Error(
      `Two factor authentication not handled properly for client with ID: ${req.client.id} but not turned on for user with ID: ${req.user.id}`
    );
  } catch (err) {
    next(err);
  }
};

/**
 * Check if required fields is set
 */
exports.checkRequiredUserFields = async (req, res, next) => {
  const requiredFields = req.client.requiredUserFields;
  const user = req.user;
  let error;

  if (requiredFields) {
    requiredFields.forEach((field) => {
      // Consent field is a special case since it can contain multiple client IDs
      if (field === 'emailNotificationConsent') {
        const clientId = String(req?.client?.id);
        const currentValue = req?.user?.emailNotificationConsent || {};
        const clientConsentIsSet = currentValue.hasOwnProperty(clientId);

        if (!clientConsentIsSet) {
          error = true;
          return;
        }
      }

      // Privacy consent is stored per client ID as a timestamp
      if (field === 'privacyConsent') {
        const clientId = String(req?.client?.id);
        const currentValue = req?.user?.privacyConsentAt || {};
        const clientConsentIsSet = currentValue.hasOwnProperty(clientId);

        if (!clientConsentIsSet) {
          error = true;
        }
        return;
      }

      // if at least one required field is empty, set to error
      error = error || !req.user[field];
    });
  }

  // A stored access code only counts while it is a valid code of this client;
  // otherwise clear it so the required-fields form asks for it again.
  if (!error && requiredFields && requiredFields.includes('accessCode')) {
    try {
      if (!(await codeExistsForClient(user.accessCode, req.client.id))) {
        await user.update({ accessCode: null });
        error = true;
      }
    } catch (err) {
      return next(err);
    }
  }

  // if error redirect to register
  if (error) {
    res.redirect(
      `/auth/required-fields?clientId=${
        req.client.clientId
      }&redirect_uri=${req.redirectUri ? encodeURIComponent(req.redirectUri) : ''}`
    );
  } else {
    next();
  }
};

exports.create = (req, res, next) => {
  const {
    name,
    description,
    exposedUserFields,
    requiredUserFields,
    redirectUrl,
    authTypes,
    config,
    allowedDomains,
    twoFactorRoles,
  } = req.body;
  const clientId = randomToken();
  const clientSecret = randomToken();

  const values = {
    name,
    description,
    exposedUserFields,
    requiredUserFields,
    redirectUrl,
    authTypes,
    clientId,
    clientSecret,
    allowedDomains,
    config,
    twoFactorRoles,
  };

  db.Client.create(values)
    .then((client) => {
      req.client = client;
      next();
    })
    .catch((err) => {
      next(err);
    });
};

exports.update = (req, res, next) => {
  const {
    name,
    description,
    exposedUserFields,
    requiredUserFields,
    redirectUrl,
    authTypes,
    config,
    allowedDomains,
    twoFactorRoles,
  } = req.body;

  req.client
    .update({
      name,
      description,
      redirectUrl,
      exposedUserFields,
      requiredUserFields,
      authTypes,
      config,
      allowedDomains,
      twoFactorRoles,
    })
    .then((client) => {
      next();
    })
    .catch((err) => {
      console.log('update err', err);
      next(err);
    });
};

exports.deleteOne = (req, res, next) => {
  req.client
    .destroy()
    .then((response) => {
      next();
    })
    .catch((err) => {
      next(err);
    });
};
