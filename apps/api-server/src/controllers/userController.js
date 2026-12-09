/**
 * User controller.
 *
 * Request/response orchestration for the user routes. Extracted from
 * routes/api/user.js (#1640); see doc/adr-0001-api-server-layering.md.
 * Business logic lives in services/userDeduplication.js and
 * services/userUnsubscribe.js. Handlers are exported individually so the route
 * file wires them into the same middleware chains, in the same order.
 */
const Sequelize = require('sequelize');
const { Op } = Sequelize;
const createError = require('http-errors');
const merge = require('merge');
const config = require('config');
const db = require('../db');
const authSettings = require('../util/auth-settings');
const hasRole = require('../lib/sequelize-authorization/lib/hasRole');
const { applyUserSearchFilter } = require('../lib/user-search-filter');
const { dedupeUsersByIdentity } = require('../services/userDeduplication');
const { isValidUnsubscribeHash } = require('../services/userUnsubscribe');

// Whitelist the writable user fields off req.body (role only if caller has it).
const filterBody = (req, res, next) => {
  const data = {};
  const keys = [
    'password',
    'name',
    'nickName',
    'projectDisplayName',
    'email',
    'phoneNumber',
    'address',
    'city',
    'postcode',
    'extraData',
    'listableByRole',
    'detailsViewableByRole',
    'firstname',
    'lastname',
    'emailNotificationConsent',
  ];

  keys.forEach((key) => {
    if (typeof req.body[key] != 'undefined') {
      let value = req.body[key];
      value = typeof value === 'string' ? value.trim() : value;
      data[key] = value;
    }
  });

  // role is a special case: only if you have at least that role
  if (req.body.role && hasRole(req.user, req.body.role)) {
    data.role = req.body.role;
  }

  req.body = data;

  next();
};

const IDENTITY_FIELDS = ['email', 'password', 'name', 'phoneNumber'];

function isSameIdentity(a, b) {
  return !!(
    a?.identifier &&
    a.identifier === b?.identifier &&
    a.provider === b?.provider
  );
}

function isSamePerson(req, target) {
  return !!(
    (req.user?.id && req.user.id === target.id) ||
    isSameIdentity(req.user?.idpUser, target.idpUser)
  );
}

async function canManageIdentity(req, target) {
  const identifier = target?.idpUser?.identifier;
  if (!identifier) return true;
  if (hasRole(req.user, 'superuser')) return true;
  if (isSameIdentity(req.user?.idpUser, target.idpUser)) return true;

  const linkedUsers = await db.User.findAll({
    where: {
      idpUser: { identifier, provider: target.idpUser.provider },
      projectId: { [Op.not]: 0 },
    },
  });
  const existingProjects = await db.Project.findAll({
    where: { id: { [Op.in]: linkedUsers.map((u) => u.projectId) } },
    attributes: ['id'],
  });
  const existingProjectIds = new Set(existingProjects.map((p) => p.id));

  return linkedUsers
    .filter((u) => existingProjectIds.has(u.projectId))
    .every((u) => u.can('update', req.user));
}

async function authorizeIdentityData(req, target, userData) {
  const data = merge.recursive(true, userData);
  target.authorizeData(data, 'update', req.user);
  if (!hasRole(req.user, 'editor') && !isSamePerson(req, target))
    delete data.password;
  if (!(await canManageIdentity(req, target))) {
    for (const field of IDENTITY_FIELDS) delete data[field];
  }
  return data;
}

// Changing your own password, phone number or second factor needs a recent login,
// so a copied or stale session token alone cannot take over the identity.
const FRESH_LOGIN_SECONDS = 15 * 60;
const FRESH_LOGIN_FIELDS = ['password', 'phoneNumber'];

function requiresFreshLogin(req, target) {
  const issuedAt = req.sessionIssuedAt;
  if (issuedAt == null) return false; // fixed server tokens carry no iat
  return (
    isSamePerson(req, target) &&
    Date.now() / 1000 - issuedAt > FRESH_LOGIN_SECONDS
  );
}

const freshLoginError = () =>
  createError(403, 'Log in again to change your password or two-factor setup');

function requireFreshLoginForTwoFactorReset(req, res, next) {
  return requiresFreshLogin(req, req.results)
    ? next(freshLoginError())
    : next();
}

async function getAdminAuthConfig() {
  const adminProject = await db.Project.findByPk(config.admin.projectId);
  return authSettings.config({ project: adminProject, useAuth: 'default' });
}

async function getIdentityAuthConfig(req, target) {
  if (!hasRole(req.user, 'superuser') && !isSamePerson(req, target))
    return req.authConfig;
  return getAdminAuthConfig();
}

async function guardIdentityChanges(req, res, next) {
  try {
    const target = req.results;
    for (const field of IDENTITY_FIELDS) {
      if (
        typeof req.body[field] !== 'undefined' &&
        (req.body[field] || null) === (target[field] || null)
      )
        delete req.body[field];
    }
    if (!req.body.password) delete req.body.password;

    if (
      FRESH_LOGIN_FIELDS.some(
        (field) => typeof req.body[field] !== 'undefined'
      ) &&
      requiresFreshLogin(req, target)
    )
      return next(freshLoginError());

    const changesIdentity = IDENTITY_FIELDS.some(
      (field) => typeof req.body[field] !== 'undefined'
    );
    if (changesIdentity && !(await canManageIdentity(req, target)))
      return next(
        createError(
          403,
          'Only a superuser can change the name, email, phone number or password of a user in multiple projects'
        )
      );
    return next();
  } catch (err) {
    return next(err);
  }
}

// ----------------------------------------------------------------------------
// Shared middleware
// ----------------------------------------------------------------------------

function setUserScope(req, res, next) {
  req.scope = [];

  if (req.query.includeProject) {
    req.scope.push('includeProject');
  }

  if (req.query.byIdpUser) {
    req.scope.push({
      method: [
        'byIdpUser',
        req.query.byIdpUser.identifier,
        req.query.byIdpUser.provider,
      ],
    });
  }

  return next();
}

function requireProjectOrAdminGet(req, res, next) {
  if (req.project) {
    return next();
  } else {
    if (req.method == 'GET' && hasRole(req.user, 'admin')) {
      return next();
    }
  }
  return next(new Error('Users: project not found'));
}

// auth server settings (sets req.authConfig + req.adapter)
async function loadAuthAdapter(req, res, next) {
  try {
    req.authConfig = await authSettings.config({
      project: req.project,
      useAuth: req.query.useAuth || 'default',
    });
    req.adapter = await authSettings.adapter({ authConfig: req.authConfig });
    return next();
  } catch (err) {
    // an unknown useAuth provider must not become an unhandled rejection
    return next(createError(400, 'Unknown auth provider'));
  }
}

// ----------------------------------------------------------------------------
// Unsubscribe  (GET /unsubscribe/:userId/:userHash)
// ----------------------------------------------------------------------------

async function unsubscribe(req, res, next) {
  try {
    const userId = parseInt(req.params.userId || '');
    const userHash = req.params.userHash;

    if (!userId) return next(new Error('Users: invalid unsubscribe link'));

    const user = await db.User.findOne({ where: { id: userId } });
    if (!user) return next(new Error('Users: user not found'));

    const projectId = user.projectId;

    if (!process.env.USER_ID_SALT)
      return next(new Error('Users: unsubscribe is not configured'));

    if (!isValidUnsubscribeHash(userId, projectId, userHash))
      return next(new Error('Users: invalid unsubscribe link'));

    user.emailNotificationConsent = false;
    await user.save();

    req.authConfig = await authSettings.config({
      project: req.project,
      useAuth: req.query.useAuth || 'default',
    });
    req.adapter = await authSettings.adapter({ authConfig: req.authConfig });

    try {
      if (
        user.idpUser?.identifier &&
        user.idpUser.provider == req.authConfig.provider &&
        req.adapter.service.updateUser
      ) {
        const updatedUserData = {
          emailNotificationConsent: false,
          id: user.idpUser.identifier,
        };

        await req.adapter.service.updateUser({
          authConfig: req.authConfig,
          userData: updatedUserData,
        });
      }
    } catch (err) {
      // Unsubscribe should still succeed if the idp update fails, but do log
      console.error(
        'Could not update emailNotificationConsent on idp user:',
        err.message
      );
    }

    if (!process.env.AUTH_ADAPTER_OPENSTAD_SERVERURL) {
      res.json({
        message:
          'Je hebt je succesvol uitgeschreven voor e-mails van dit project.',
      });
    } else {
      const clientId = req.authConfig?.clientId || null;
      let redirectUrl =
        process.env.AUTH_ADAPTER_OPENSTAD_SERVERURL + '/auth/unsubscribe';
      if (clientId) redirectUrl += `?clientId=${clientId}`;

      res.redirect(redirectUrl);
    }
  } catch (err) {
    next(err);
  }
}

// ----------------------------------------------------------------------------
// List users  (GET /)
// ----------------------------------------------------------------------------

const SUBMITTER_SEARCH_LIMIT = 8;

/**
 * Search the users of one project for the "Indiener" field of the admin's resource form.
 * The general user list is for admins only; staff who may submit a resource on behalf of
 * someone else (moderators and up, see the resource controller) get this narrow search:
 * one project, no anonymous accounts, at most 8 results, only what the field shows.
 */
async function searchSubmitters(req, res, next) {
  if (!hasRole(req.user, 'moderator')) {
    return next(createError(403, 'You are not allowed to search users'));
  }
  const term = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (term.length < 2) return res.json([]);
  try {
    const where = {
      projectId: req.params.projectId,
      role: { [Op.not]: 'anonymous' },
    };
    applyUserSearchFilter(where, term);
    const users = await db.User.findAll({
      where,
      limit: SUBMITTER_SEARCH_LIMIT,
      order: [['name', 'ASC']],
    });
    return res.json(
      users.map((user) => ({
        id: user.id,
        name: user.name,
        displayName: user.displayName,
        email: user.email,
      }))
    );
  } catch (err) {
    return next(err);
  }
}

function applyListableScope(req, res, next) {
  let role = req.user.role == 'superuser' ? 'admin' : req.user.role;
  req.scope.push({ method: ['onlyListable', req.user.id, role] });
  return next();
}

function listUsers(req, res, next) {
  let { dbQuery } = req;
  const hasByIdpUserFilter =
    req.query.byIdpUser &&
    req.query.byIdpUser.identifier &&
    req.query.byIdpUser.provider;
  const shouldDedupeByIdpUser =
    !req.params.projectId &&
    req.query.uniqueByIdpUser !== '0' &&
    !hasByIdpUserFilter;
  const shouldExcludeAnonymous = req.query.excludeAnonymous === '1';
  const shouldHideMembersWithoutEmail =
    req.query.hideMembersWithoutEmail === '1';

  dbQuery.where = {
    ...req.queryConditions,
    ...dbQuery.where,
  };
  if (req.params.projectId) dbQuery.where.projectId = req.params.projectId;
  if (shouldExcludeAnonymous) {
    dbQuery.where.role = { [Op.not]: 'anonymous' };
  }
  if (shouldHideMembersWithoutEmail) {
    const isNotMemberOrHasEmail = {
      [Op.or]: [{ role: { [Op.ne]: 'member' } }, { email: { [Op.ne]: '' } }],
    };
    dbQuery.where[Op.and] = (dbQuery.where[Op.and] || []).concat(
      isNotMemberOrHasEmail
    );
  }

  if (shouldDedupeByIdpUser) {
    delete dbQuery.offset;
    delete dbQuery.limit;
    delete dbQuery.pageSize;
  }

  if (hasRole(req.user, 'moderator')) {
    applyUserSearchFilter(dbQuery.where, req.query.q);
  }

  db.User.scope(...req.scope)
    .findAndCountAll(dbQuery)
    .then(function (result) {
      const hasByIdpUserFilter =
        req.query.byIdpUser &&
        req.query.byIdpUser.identifier &&
        req.query.byIdpUser.provider;
      const shouldDedupeByIdpUser =
        !req.params.projectId &&
        req.query.uniqueByIdpUser !== '0' &&
        !hasByIdpUserFilter;
      const rows = shouldDedupeByIdpUser
        ? dedupeUsersByIdentity(result.rows)
        : result.rows;

      req.results = rows;
      req.dbQuery.count = rows.length;
      return next();
    })
    .catch(next);
}

function respondResults(req, res, next) {
  res.json(req.results);
}

function respondCreatedUser(req, res, next) {
  return res.json(req.results.toJSON(req.user));
}

// ----------------------------------------------------------------------------
// Create user  (POST /)
// ----------------------------------------------------------------------------

function requireProject(req, res, next) {
  if (!req.project) return next(createError(401, 'Project niet gevonden'));
  return next();
}

function requireCanCreateUsers(req, res, next) {
  const mayCreateRoleForEndedProject =
    ['admin', 'editor'].includes(req.body?.role) &&
    hasRole(req.user, req.body.role);
  if (!(
    mayCreateRoleForEndedProject ||
    (req.project.config &&
      req.project.config.users &&
      req.project.config.users.canCreateNewUsers)
  ))
    return next(createError(401, 'Gebruikers mogen niet aangemaakt worden'));
  return next();
}

async function loadReferenceUserFromIdp(req, res, next) {
  if (!req.body.idpUser) return next();
  // Importing an identity that lives in other projects is a cross-project
  // operation; project admins must not be able to pull in foreign identities.
  if (!hasRole(req.user, 'superuser'))
    return next(createError(403, 'Not allowed to import an existing user'));
  // new user is another instance of an existing user
  if (
    !req.body.idpUser?.identifier ||
    !req.body.idpUser.provider ||
    req.body.idpUser.provider != req.authConfig.provider
  )
    return next(createError(400, 'User not found'));
  let referenceUser = await db.User.findOne({
    where: {
      idpUser: {
        identifier: req.body.idpUser.identifier,
        provider: req.body.idpUser.provider,
      },
      projectId: { [Sequelize.Op.not]: req.params.projectId },
    },
  });
  if (!referenceUser) return next(createError(400, 'User not found'));
  try {
    req.oAuthUser = await req.adapter.service.fetchUserData({
      authConfig: req.authConfig,
      userId: req.body.idpUser.identifier,
    });
    req.referenceUser = referenceUser;
    return next();
  } catch (err) {
    return next(err);
  }
}

function fetchOAuthUserByEmail(req, res, next) {
  if (req.oAuthUser) return next();
  // Look for an Openstad user with this e-mail
  // TODO: other types of users
  if (!req.body.email)
    return next(createError(401, 'E-mail is a required field'));
  let email = req.body && req.body.email;
  req.adapter.service
    .fetchUserData({ authConfig: req.authConfig, email })
    .then((json) => {
      req.oAuthUser = json;
      return next();
    })
    .catch(next);
}

/**
 * In case a user exists for that e-mail in the oAuth api move on, otherwise create it
 */
function createOAuthUserIfMissing(req, res, next) {
  if (req.oAuthUser) return next();
  // in case no oauth user is found with this e-mail create it
  if (!req.adapter?.service?.createUser)
    throw createError(400, 'Users can not be created for this provider');
  req.adapter.service
    .createUser({ authConfig: req.authConfig, userData: req.body })
    .then((json) => {
      req.oAuthUser = json;
      next();
    })
    .catch(next);
}

// check if user not already exists in API
function ensureUserNotExists(req, res, next) {
  db.User.scope(...req.scope)
    .findOne({
      where: {
        idpUser: {
          identifier: req.oAuthUser.idpUser.identifier,
          provider: req.oAuthUser.idpUser.provider,
        },
        projectId: req.project.id,
      },
    })
    .then((found) => {
      if (found) {
        console.log(`user already exists: id=${found.id}`);
        throw new Error('User already exists');
      } else {
        next();
      }
    })
    .catch(next);
}

async function createUser(req, res, next) {
  const data = {
    ...req.body,
    ...req.oAuthUser,
    projectId: req.project.id,
    role: req.body.role || req.oAuthUser.role || 'member',
    lastLogin: Date.now(),
    emailNotificationConsent: null,
    privacyConsentAt: null,
  };

  db.User.authorizeData(data, 'create', req.user)
    .create(data)
    .then(async (result) => {
      req.results = result;
      if (req.referenceUser)
        await req.adapter.service.updateUser({
          authConfig: req.authConfig,
          userData: {
            id: req.oAuthUser.idpUser.identifier,
            role: req.body.role ? result.role : undefined,
          },
        });
      return next();
    })
    .catch(function (error) {
      // todo: dit komt uit de oude routes; maak het generieker
      if (
        typeof error == 'object' &&
        error instanceof Sequelize.ValidationError
      ) {
        let errors = [];

        error.errors.forEach(function (error) {
          errors.push(error.message);
        });

        res.status(422).json(errors);
      } else {
        next(error);
      }
    });
}

// ----------------------------------------------------------------------------
// Two-factor
// ----------------------------------------------------------------------------

function withTwoFactorTarget(req, res, next) {
  const where = { id: parseInt(req.params.userId) };
  if (req.params.projectId) where.projectId = req.params.projectId;

  return db.User.scope(...req.scope)
    .findOne({ where })
    .then((found) => {
      if (!found) throw createError(404, 'User not found');
      req.results = found;
      next();
      return null;
    })
    .catch(next);
}

async function canManageTwoFactor(req, res, next) {
  try {
    if (
      !(req.results && req.results.can && req.results.can('update')) ||
      !(await canManageIdentity(req, req.results))
    )
      return next(
        createError(403, 'You cannot manage two factor for this User')
      );
    return next();
  } catch (err) {
    return next(err);
  }
}

async function getTwoFactorStatus(req, res, next) {
  try {
    const identifier = req.results.idpUser?.identifier;
    if (!identifier) return res.json({ twoFactorEnabled: false });

    const authConfig = await getAdminAuthConfig();
    const adapter = await authSettings.adapter({ authConfig });

    let authUser;
    try {
      authUser = await adapter.service.fetchUserData({
        authConfig,
        userId: identifier,
      });
    } catch (err) {
      if (err?.message === 'Auth server user lookup returned 404') {
        return res.json({ twoFactorEnabled: false });
      }
      throw err;
    }

    res.json({ twoFactorEnabled: authUser?.twoFactorConfigured === 1 });
  } catch (err) {
    next(err);
  }
}

async function resetTwoFactor(req, res, next) {
  try {
    const user = req.results;

    req.authConfig = await authSettings.config({
      project: req.project,
      useAuth: req.query.useAuth || 'default',
    });
    req.adapter = await authSettings.adapter({ authConfig: req.authConfig });

    if (user.idpUser?.identifier && req.adapter.service.updateUser) {
      await req.adapter.service.updateUser({
        authConfig: await getIdentityAuthConfig(req, user),
        userData: {
          id: user.idpUser.identifier,
          twoFactorToken: null,
          twoFactorConfigured: null,
        },
      });
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ----------------------------------------------------------------------------
// Anonymize user
// ----------------------------------------------------------------------------

function loadTargetUser(req, res, next) {
  // this user
  req.userId = parseInt(req.params.userId);
  if (!req.userId) return next(new createError(404, 'User not found'));
  return db.User.scope(...req.scope)
    .findOne({
      where: { id: req.userId, projectId: req.params.projectId },
      //where: { id: userId }
    })
    .then((found) => {
      if (!found) throw new createError(404, 'User not found');
      req.targetUser = found;
      req.externalUserId = found.idpUser.identifier;
      req.externalUserProvider = found.idpUser.provider;
      next();
      return null;
    })
    .catch(next);
}

function loadLinkedUsers(req, res, next) {
  if (!req.externalUserId) return next();
  // this user on other projects
  let where = {
    idpUser: {
      identifier: req.externalUserId,
      provider: req.externalUserProvider,
    },
    [Op.not]: { id: req.userId },
  };
  db.User.scope(...req.scope)
    .findAll({
      where,
    })
    .then((found) => {
      if (!found) return next();
      req.linkedUsers = found;
      next();
      return null;
    })
    .catch(next);
}

async function parseOnlyUserIds(req, res, next) {
  // if body contains user ids then anonymize only those
  try {
    let ids = req.body && req.body.onlyUserIds;
    if (!ids) return next();
    if (!Array.isArray(ids)) ids = [ids];
    ids = ids.map((id) => parseInt(id)).filter((id) => Number.isInteger(id));
    if (ids.length) req.onlyUserIds = ids;
  } catch (err) {
    return next(err);
  }
  return next();
}

async function parseOnlyProjectIds(req, res, next) {
  // if body contains project ids then anonymize only the users for those projects
  try {
    let ids = req.body && req.body.onlyProjectIds;
    if (!ids) return next();
    if (!Array.isArray(ids)) ids = [ids];
    ids = ids.map((id) => parseInt(id)).filter((id) => Number.isInteger(id));
    if (ids.length) {
      let users = [req.targetUser, ...req.linkedUsers];
      let userIds = ids
        .map((projectId) => users.find((user) => projectId == user.projectId))
        .filter((user) => !!user)
        .map((user) => user.id);
      req.onlyUserIds = (req.onlyUserIds || []).concat(userIds);
      req.onlyUserIds = req.onlyUserIds.filter(
        (value, index, self) => self.indexOf(value) === index
      ); // filter duplication
    }
  } catch (err) {
    return next(err);
  }
  return next();
}

function parseAnonymizeUserName(req, res, next) {
  const value =
    typeof req.body?.anonymizeUserName === 'string'
      ? req.body.anonymizeUserName.trim()
      : '';
  req.anonymizeUserName = value || undefined;
  return next();
}

async function anonymizeTargetUser(req, res, next) {
  let result;
  if (!(
    req.targetUser &&
    req.targetUser.can &&
    req.targetUser.can('update', req.user)
  ))
    return next(createError(403, 'You cannot update this User'));
  if (req.params.all) {
    const selected = (req.linkedUsers || []).filter(
      (user) => !req.onlyUserIds || req.onlyUserIds.includes(user.id)
    );
    if (!selected.every((user) => user.can && user.can('update', req.user)))
      return next(createError(403, 'You cannot update this User'));
  }
  if (req.onlyUserIds && !req.onlyUserIds.includes(req.targetUser.id)) {
    req.results = {
      resources: [],
      comments: [],
      votes: [],
      users: [],
      projects: [],
    };
    return next();
  }
  try {
    if (req.params.willOrDo == 'do') {
      result = await req.targetUser.doAnonymize(req.anonymizeUserName, {
        deleteVotes: false,
      });
    } else {
      result = await req.targetUser.willAnonymize();
    }
    result.users = [result.user];
    delete result.user;
    result.projects = [result.project];
    delete result.project;
    req.results = result;
  } catch (err) {
    return next(err);
  }
  return next();
}

async function anonymizeLinkedUsers(req, res, next) {
  if (!req.params.all) return next();
  if (!req.linkedUsers) return next();
  try {
    for (const user of req.linkedUsers) {
      if (!req.onlyUserIds || req.onlyUserIds.includes(user.id)) {
        let result;
        if (!(user && user.can && user.can('update', req.user)))
          return next(createError(403, 'You cannot update this User'));
        if (req.params.willOrDo == 'do') {
          result = await user.doAnonymize(req.anonymizeUserName, {
            deleteVotes: false,
          });
        } else {
          result = await user.willAnonymize();
        }
        req.results.users.push(result.user);
        req.results.projects.push(result.project);
        req.results.resources = req.results.resources.concat(
          result.resources || []
        );
        req.results.comments = req.results.comments.concat(
          result.comments || []
        );
        req.results.votes = req.results.votes.concat(result.votes || []);
      }
    }
  } catch (err) {
    return next(err);
  }
  return next();
}

function loadRemainingUsers(req, res, next) {
  if (!req.externalUserId) return next();
  // refresh: this user including other projects
  let where = {
    idpUser: {
      identifier: req.externalUserId,
      provider: req.externalUserProvider,
    },
  };
  db.User.scope(...req.scope)
    .findAll({
      where,
    })
    .then((found) => {
      if (!found) return next();
      req.remainingUsers = found;
      next();
      return null;
    })
    .catch(next);
}

async function deleteOAuthUserIfNoneRemain(req, res, next) {
  if (req.params.willOrDo != 'do') return next();
  if (!req.remainingUsers || req.remainingUsers.length > 0) return next();

  // no api users left for this oauth user, so remove the oauth user
  try {
    let authConfig = await authSettings.config({
      project: req.project,
      useAuth: req.query.useAuth || 'default',
    });
    let adapter = await authSettings.adapter({ authConfig: req.authConfig });
    if (adapter.service.deleteUser) {
      adapter.service
        .deleteUser({
          authConfig,
          userData: { id: req.externalUserId },
        })
        .catch((err) =>
          console.error('Error deleting auth user after anonymizing user:', err)
        );
    }
  } catch (err) {
    return next(err);
  }
  return next();
}

function attachUserToAnonymizeResults(req, res, next) {
  // customized version of auth.useReqUser
  Object.keys(req.results).forEach((which) => {
    req.results[which] &&
      req.results[which].forEach((result) => {
        result.auth = { ...result.auth, user: req.user };
      });
  });
  return next();
}

// ----------------------------------------------------------------------------
// Single user: view / update / delete  (/:userId)
// ----------------------------------------------------------------------------

function loadUser(req, res, next) {
  const userId = parseInt(req.params.userId, 10);
  if (!userId) return next(createError(400, 'Invalid user id'));
  const where = { id: userId };
  if (req.params.projectId) where.projectId = req.params.projectId;
  db.User.scope(...req.scope)
    .findOne({ where })
    .then((found) => {
      if (!found) throw new createError(404, 'User not found');
      req.results = found;
      next();
    })
    .catch(next);
}

function requireModeratorOrOwner(req, res, next) {
  const user = req.user;
  const target = req.results;
  const isPrivileged = hasRole(user, 'moderator');
  const isOwner =
    (user && user.id && target && user.id === target.id) ||
    (user &&
      user.idpUser &&
      target &&
      target.idpUser &&
      user.idpUser.identifier &&
      user.idpUser.identifier === target.idpUser.identifier);
  if (!isPrivileged && !isOwner) {
    return next(createError(403, 'You cannot view this User'));
  }
  return next();
}

function checkUserUpdatable(req, res, next) {
  if (!(req.results && req.results.can && req.results.can('update')))
    throw createError(400, 'You cannot update this User');
  return next();
}

async function updateUser(req, res, next) {
  let user = req.results;
  let userData = merge.recursive(true, req.body);

  try {
    if (user.idpUser?.identifier) {
      let updatedUserData = merge(true, userData, {
        id: user.idpUser && user.idpUser.identifier,
      });
      const updatedUserDataForProject = merge.recursive({}, updatedUserData);

      if (
        req.results.idpUser.provider == req.authConfig.provider &&
        req.adapter.service.updateUser
      ) {
        const authorizedData = await authorizeIdentityData(req, user, userData);
        const id = user.idpUser.identifier;
        const identityData = { id };
        for (const field of IDENTITY_FIELDS) {
          if (typeof authorizedData[field] !== 'undefined')
            identityData[field] = authorizedData[field];
          delete authorizedData[field];
        }
        if (Object.keys(identityData).length > 1) {
          await req.adapter.service.updateUser({
            authConfig: await getIdentityAuthConfig(req, user),
            userData: identityData,
          });
        }
        updatedUserData = await req.adapter.service.updateUser({
          authConfig: req.authConfig,
          userData: merge(true, authorizedData, { id }),
        });
      }

      // user updates should not be done on certain project specific fields
      let synchronizedUpdatedUserData = merge.recursive({}, updatedUserData);
      let userProjectSpecificFields = [
        'nickName',
        'projectDisplayName',
        'role',
        'emailNotificationConsent',
        'privacyConsentAt',
        'listableByRole',
        'detailsViewableByRole',
        'lastLogin',
        'isNotifiedAboutAnonymization',
      ]; // todo: dit moet natuurlijk niet hier, maar dat is nu minder relevant
      for (let userProjectSpecificField of userProjectSpecificFields) {
        delete synchronizedUpdatedUserData[userProjectSpecificField];
      }

      const idpUser = updatedUserData.idpUser || user.idpUser;
      let apiUsers = await db.User.scope(['includeProject']).findAll({
        where: {
          idpUser: {
            identifier: idpUser.identifier,
            provider: idpUser.provider,
          },
          projectId: { [Op.not]: 0 },
        },
      });

      const existingProjects = await db.Project.findAll({
        where: {
          id: { [Op.in]: apiUsers.map((apiUser) => apiUser.projectId) },
        },
        attributes: ['id'],
      });
      const existingProjectIds = new Set(
        existingProjects.map((project) => project.id)
      );

      const syncErrors = [];
      await Promise.all(
        apiUsers.map(async (apiUser) => {
          if (!existingProjectIds.has(apiUser.projectId)) {
            return;
          }
          const isCurrentProject = apiUser.projectId == req.params.projectId;
          let data = merge.recursive(
            {},
            isCurrentProject
              ? updatedUserDataForProject
              : synchronizedUpdatedUserData
          );

          if (!apiUser.can('update', req.user)) return;

          if (
            data?.idpUser &&
            !data.idpUser.accesstoken &&
            apiUser?.idpUser?.accesstoken
          ) {
            data.idpUser.accesstoken = apiUser.idpUser.accesstoken;
          }

          try {
            await apiUser.authorizeData(data, 'update', req.user).update(data);
          } catch (err) {
            syncErrors.push(err);
          }
        })
      );

      if (syncErrors.length) {
        console.error(
          `User update: one or more user records failed to update (${syncErrors.length}):`,
          syncErrors.map((e) => e.message)
        );
      }
    } else {
      let apiUser = await db.User.scope(['includeProject']).findOne({
        where: {
          id: user.id,
          projectId: req.params.projectId,
        },
      });
      await apiUser
        .authorizeData(userData, 'update', req.user)
        .update(userData);
    }

    return next();
  } catch (err) {
    console.log(err);
    if (err.status === 403)
      return next(
        createError(
          403,
          'The auth server did not allow changing the name, email, phone number or password of this user'
        )
      );
    return next(createError(500, 'User update failed'));
  }
}

async function respondUpdatedUser(req, res, next) {
  try {
    const result = await db.User.findOne({
      where: { id: req.params.userId, projectId: req.params.projectId },
    });
    if (!result) return next(createError(404, 'User not found'));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  const user = req.results;

  if (!(user && user.can && user.can('delete')))
    return next(new Error('You cannot delete this User'));

  /**
   * An oauth user can have multiple users in the api, every project has it's own user and right
   * In case for this oauth user there is only one project user in the API we also delete the oAuth user
   * Otherwise we keep the oAuth user since it's still needed for the other website
   */
  const userForAllProjects = await db.User.findAll({
    where: {
      idpUser: { identifier: user.idpUser && user.idpUser.identifier },
    },
  });
  if (userForAllProjects.length <= 1) {
    let authConfig = await authSettings.config({
      project: req.project,
      useAuth: req.query.useAuth || 'default',
    });
    let adapter = await authSettings.adapter({ authConfig: req.authConfig });
    if (adapter.service.deleteUser) {
      adapter.service
        .deleteUser({
          authConfig,
          userData: {
            id: user.idpUser.identifier,
            provider: user.idpUser.provider,
          },
        })
        .catch((err) =>
          console.error('Error deleting auth user after deleting user:', err)
        );
    }
  }

  /**
   * Delete all connected comments, votes and resources created by the user
   * TODO: dit is niet meer nodig als we paranoid er uit halen
   */
  await db.Resource.destroy({ where: { userId: req.results.id } });
  await db.Comment.destroy({ where: { userId: req.results.id } });
  await db.Vote.destroy({ where: { userId: req.results.id } });

  /**
   * Make anonymous? Delete posts
   */
  return req.results
    .destroy({ force: true })
    .then(() => {
      res.json({ user: 'deleted' });
    })
    .catch(next);
}

module.exports = {
  filterBody,
  setUserScope,
  requireProjectOrAdminGet,
  loadAuthAdapter,
  // unsubscribe
  unsubscribe,
  // list
  searchSubmitters,
  applyListableScope,
  listUsers,
  respondResults,
  // create
  requireProject,
  requireCanCreateUsers,
  loadReferenceUserFromIdp,
  fetchOAuthUserByEmail,
  createOAuthUserIfMissing,
  ensureUserNotExists,
  createUser,
  respondCreatedUser,
  // two-factor
  withTwoFactorTarget,
  canManageTwoFactor,
  requireFreshLoginForTwoFactorReset,
  getTwoFactorStatus,
  resetTwoFactor,
  // anonymize
  loadTargetUser,
  loadLinkedUsers,
  parseOnlyUserIds,
  parseOnlyProjectIds,
  parseAnonymizeUserName,
  anonymizeTargetUser,
  anonymizeLinkedUsers,
  loadRemainingUsers,
  deleteOAuthUserIfNoneRemain,
  attachUserToAnonymizeResults,
  // single user
  loadUser,
  requireModeratorOrOwner,
  checkUserUpdatable,
  guardIdentityChanges,
  updateUser,
  respondUpdatedUser,
  deleteUser,
};
