const { checkSchema, validationResult } = require('express-validator');
const db = require('../db');
const normalizeEmail = require('../utils/normalizeEmail');
const userProfileValidation = require('../config/user').validation.profile;
const bcrypt = require('bcrypt');
const saltRounds = 10;
const Promise = require('bluebird');
const clientAuth = require('../utils/clientAuth');
const { isAdminClient } = require('./admin');

exports.withAll = (req, res, next) => {
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 1000;
  const offset = req.query.offset ? parseInt(req.query.offset, 10) : 0;
  const search = req.query.search ? req.query.search : false;

  let where = {};

  if (search) {
    where = {
      [db.Sequelize.Op.or]: [
        { email: { [db.Sequelize.Op.like]: '%' + search + '%' } },
        { name: { [db.Sequelize.Op.like]: '%' + search + '%' } },
      ],
    };
  }

  // deze slaat nergens op en heb ik dus verwijderd
  // if (req.query.clientId) {
  //   where.clientId = req.client.id;
  // }

  if (req.query.email) {
    where.email = normalizeEmail(req.query.email);
  }

  // A non-admin client only lists users linked to itself. An exact e-mail
  // lookup stays possible, so a project can add an existing account.
  const scope =
    req.query.email || isAdminClient(req.user)
      ? Promise.resolve()
      : linkedUserIds(req.user?.id).then((ids) => {
          where.id = ids;
        });

  scope
    .then(() =>
      db.User.findAll({ where, limit, offset, order: [['id', 'DESC']] })
    )
    .then((response) => {
      req.users = response;
      req.users = req.users.map((user) => {
        return user;
      });
      req.totalCodeCount = response.length;
      next();
    })
    .catch((err) => {
      console.log(
        `[${new Date().toISOString()}][auth] user fetch error: ${err?.message}`
      );
      next(err);
    });
};

exports.withOne = (req, res, next) => {
  const userId = req.body.userId ? req.body.userId : req.params.userId;
  db.User.scope(['includeUserRoles'])
    .findOne({ where: { id: userId } })
    .then((user) => {
      if (!user) {
        const err = new Error('User not found');
        err.status = 404;
        return next(err);
      }
      req.userObject = user;
      next();
    })
    .catch((err) => {
      next(err);
    });
};

exports.withRoleForClient = (req, res, next) => {
  clientAuth
    .resolveRoleForClient(req.user, req.client)
    .then((role) => {
      req.currentClientRole = role;
      req.user.role = role;

      // Never create the admin client's auth entry here: only a login on the
      // admin client may set its authenticatedAt.
      const hasEntry = !!clientAuth.getClientAuth(req.session, req.client);
      if (
        req.session &&
        req.client &&
        (hasEntry || !isAdminClient(req.client))
      ) {
        clientAuth.setClientAuth(req.session, req.client, { role });
        req.currentClientAuth = clientAuth.getClientAuth(
          req.session,
          req.client
        );
      }

      next();
    })
    .catch((err) => {
      next(err);
    });
};

exports.withOneByEmail = (req, res, next) => {
  const email = normalizeEmail(
    req.body.email ? req.body.email : req.query.email
  );
  db.User.findOne({ where: { email } })
    .then((user) => {
      req.userObject = user;

      next();
    })
    .catch((err) => {
      next(err);
    });
};

exports.validateUser = async (req, res, next) => {
  /*  userFields.forEach ((field) => {
    let fields = req.assert(field.key, field.message)

    if (field.required) {
      fields.not().isEmpty();
    }

    if (field.maxLength) {
      fields.isLength({ maxLength: fields.maxLength });
    }

    if (field.email) {
      fields.isEmail();
    }
  });
*/

  /**
   * Set user email to the body, in order to validate the email in user
   */
  if (!req.body.email && req.user) {
    req.body.email = req.user.email;
  }

  await checkSchema(userProfileValidation).run(req);
  const result = validationResult(req);

  if (result.errors && result.errors.length) {
    req.flash('error', result.errors);
    res.redirect(req.header('Referer') || '/account');
  } else {
    next();
  }
};

exports.create = (req, res, next) => {
  let {
    name,
    email,
    streetName,
    houseNumber,
    suffix,
    postcode,
    accessCode,
    emailNotificationConsent,
    city,
    phoneNumber,
    hashedPhoneNumber,
    password,
  } = req.body;

  db.User.create({
    name,
    email,
    streetName,
    houseNumber,
    suffix,
    postcode,
    emailNotificationConsent,
    accessCode,
    city,
    phoneNumber,
    password: password ? bcrypt.hashSync(password, saltRounds) : null,
  })
    .then((user) => {
      req.userObject = user;
      next();
    })
    .catch((err) => {
      next(err);
    });
};

const forbidden = () => {
  const err = new Error('Forbidden');
  err.status = 403;
  return err;
};

// Same check as update() uses to decide whether a body key is written
const isWritten = (value) =>
  !!value || value === 0 || value === null || value === false;

const identityKeys = [
  'email',
  'password',
  'twoFactorToken',
  'twoFactorConfigured',
  'name',
  'phoneNumber',
  'hashedPhoneNumber',
];

// Clients a user is linked to: roles, access tokens and logged logins.
const linkedClientIds = async (user) => {
  const [tokens, logs] = await Promise.all([
    db.AccessToken.findAll({ where: { userID: user.id } }),
    db.ActionLog.findAll({ where: { userId: user.id } }),
  ]);
  return new Set(
    [
      ...(user.roles || []).map((role) => role.clientId),
      ...tokens.map((token) => token.clientID),
      ...logs.map((log) => log.clientId),
    ]
      .filter((id) => id !== null && id !== undefined)
      .map(Number)
  );
};

// Users linked to a client: the inverse of linkedClientIds.
const linkedUserIds = async (clientId) => {
  const [roles, tokens, logs] = await Promise.all([
    db.UserRole.findAll({ where: { clientId } }),
    db.AccessToken.findAll({ where: { clientID: clientId } }),
    db.ActionLog.findAll({
      where: { clientId, userId: { [db.Sequelize.Op.ne]: null } },
    }),
  ]);
  return [
    ...new Set([
      ...roles.map((role) => role.userId),
      ...tokens.map((token) => token.userID),
      ...logs.map((log) => log.userId),
    ]),
  ];
};

// A non-admin client may only touch the identity of, or delete, a user that is
// linked to that client and to no other client; otherwise it could take over
// accounts of other projects. Users without any link are refused as well.
const ensureOwnedByClient = async (req) => {
  if (isAdminClient(req.user)) return;
  const linked = await linkedClientIds(req.userObject);
  const ownId = Number(req.user?.id);
  if (!linked.size || [...linked].some((id) => id !== ownId)) {
    throw forbidden();
  }
};

exports.ensureIdentityWriteAllowed = (req, res, next) => {
  const touchesIdentity = identityKeys.some((key) => isWritten(req.body[key]));
  if (!touchesIdentity) return next();
  ensureOwnedByClient(req).then(() => next(), next);
};

exports.ensureDeleteAllowed = (req, res, next) => {
  ensureOwnedByClient(req).then(() => next(), next);
};

exports.update = async (req, res, next) => {
  const keysToUpdate = [
    'name',
    'email',
    'streetName',
    'houseNumber',
    'suffix',
    'postcode',
    'accessCode',
    'city',
    'phoneNumber',
    'hashedPhoneNumber',
    'password',
    'requiredFields',
    'exposedFields',
    'authTypes',
    'twoFactorConfigured',
    'twoFactorToken',
  ];

  let data = {};
  keysToUpdate.forEach((key) => {
    if (isWritten(req.body[key])) {
      let value = req.body[key];

      if (key === 'password' && value) {
        value = bcrypt.hashSync(value, saltRounds);
      }

      data[key] = value;
    }
  });

  const clientId = req?.body?.clientId || null;
  const hasEmailConsent = req.body.hasOwnProperty('emailNotificationConsent');
  const hasPrivacyConsent = req.body.privacyConsent === true;

  if (clientId && (hasEmailConsent || hasPrivacyConsent)) {
    await db.Client.findOne({ where: { clientId: clientId } })
      .then((client) => {
        if (client) {
          const projectId = String(client.id);

          if (hasEmailConsent) {
            const currentConsent = {
              ...(req.userObject.emailNotificationConsent || {}),
            };
            currentConsent[projectId] = req.body.emailNotificationConsent;
            data.emailNotificationConsent = currentConsent;
          }

          if (hasPrivacyConsent) {
            const currentPrivacyConsent = {
              ...(req.userObject.privacyConsentAt || {}),
            };
            if (!currentPrivacyConsent.hasOwnProperty(projectId)) {
              currentPrivacyConsent[projectId] = new Date().toISOString();
            }
            data.privacyConsentAt = currentPrivacyConsent;
          }

          req.userObject
            .update(data)
            .then((user) => {
              req.userObject = user;
              next();
            })
            .catch((err) => {
              next(err);
            });
        }
      })
      .catch((err) => {});
  } else {
    req.userObject
      .update(data)
      .then((user) => {
        req.userObject = user;
        next();
      })
      .catch((err) => {
        next(err);
      });
  }
};

exports.saveRoles = (req, res, next) => {
  const roles = req.body.roles;

  // console.log(' typeof req.body.roles',  typeof req.body.roles,  req.body.roles)

  if (!roles || typeof req.body.roles !== 'object') {
    next();
  } else {
    const userId = req.userObject.id;
    const saveRoles = [];
    let forbiddenRole = false;

    Object.keys(roles).forEach((clientId) => {
      if (clientId) {
        let role = roles[clientId] ? roles[clientId] : false;
        let roleId = parseInt(role, 10);
        if (!(roleId && Number.isInteger(roleId))) {
          let found = req.roles.find(
            (availableRole) => availableRole.name == role
          );
          roleId = found && found.id;
        }

        if (roleId) {
          clientId = clientId.replace(/'/g, '');
          let parsedClientId = parseInt(clientId, 10);
          if (!(
            parsedClientId &&
            clientId == parsedClientId &&
            Number.isInteger(parsedClientId)
          )) {
            let found = req.clients.find(
              (availableClient) => availableClient.clientId == clientId
            );
            parsedClientId = found && found.id;
          }
          // A non-admin client may only set roles for itself
          if (!isAdminClient(req.user) && parsedClientId !== req.user?.id) {
            forbiddenRole = true;
            return;
          }
          saveRoles.push(() => {
            return createOrUpdateUserRole(parsedClientId, userId, roleId);
          });
        }
      }
    });

    if (forbiddenRole) return next(forbidden());

    Promise.map(saveRoles, (saveRole) => saveRole())
      .then(() => {
        next();
      })
      .catch((err) => {
        console.log('==> update err', err);
        next(err);
      });
  }
};

const createOrUpdateUserRole = (clientId, userId, roleId) => {
  return new Promise((resolve, reject) => {
    db.UserRole.findOne({ where: { clientId, userId } })
      .then((userRole) => {
        if (userRole) {
          return userRole.update({ roleId: roleId });
        } else {
          return db.UserRole.create({ clientId, roleId, userId });
        }
      })
      .then(() => {
        resolve();
      })
      .catch((err) => {
        reject(err);
      });
  });
};

exports.validateUniqueEmail = (req, res, next) => {
  db.User.findOne({ where: { email: req.body.email } }).then((user) => {
    if (user) {
      req.flash('error', {
        msg: 'E-mail al in gebruik!',
      });
      res.redirect(req.header('Referer') || '/account');
    } else {
      next();
    }
  });
};

exports.validatePassword = (req, res, next) => {
  if (
    req.body.password &&
    req.body.password === req.body.password_confirm &&
    req.body.password.length >= 8
  ) {
    next();
  } else {
    req.flash('error', { msg: 'Incorrect wachtwoord' });
    res.redirect(req.header('Referer') || '/account');
  }
};

exports.validateEmail = (req, res, next) => {
  if (req.body.email && req.body.email === req.user.email) {
    next();
  } else {
    req.flash('error', { msg: 'Incorrect email' });
    res.redirect(req.header('Referer') || '/account');
  }
};

exports.deleteOne = (req, res, next) => {
  req.userObject
    .destroy()
    .then(() => {
      next();
    })
    .catch((err) => {
      next(err);
    });
};
