const config = require('config');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const merge = require('merge');
const createError = require('http-errors');
const db = require('../db');
const authSettings = require('../util/auth-settings');
const auditLogService = require('../services/audit-log');
const { isExpired } = require('../lib/api-token-status');
const { parseAuthHeader } = require('./parse-auth-header');
const { isRevoked } = require('../util/login-revocation');

const INVALID_TOKEN_ERRORS = [
  'TokenExpiredError',
  'JsonWebTokenError',
  'NotBeforeError',
];
const REJECTED_SESSION_ERRORS = [
  'Auth server rejected access token',
  'Auth server user lookup returned 404',
];
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

let adapters = {};
const uploadPathSuffixes = [
  '/upload/image',
  '/upload/images',
  '/upload/document',
  '/upload/documents',
];

// RFC 7235 allows any amount of whitespace between the auth scheme and its
// credentials, so match the scheme tolerantly instead of assuming a single
// space. Both quantifiers run over disjoint character classes, so there is no
// backtracking blow-up on a hostile header.
const BEARER_SCHEME = /^\s*bearer\s+/i;

// lastUsedAt is informational (shown in the admin token list). A reporting
// client may poll continuously, so writing it on every request would mean one
// UPDATE per request per token; only refresh it once per window.
const LAST_USED_AT_THROTTLE_MS = 5 * 60 * 1000;

/**
 * Extract the credentials from an `Authorization: Bearer <token>` header.
 * Returns null when the header is absent or uses a different scheme.
 */
function parseBearerToken(header) {
  if (typeof header !== 'string' || !BEARER_SCHEME.test(header)) return null;
  return header.replace(BEARER_SCHEME, '').trim();
}

/**
 * Whether lastUsedAt is stale enough to be worth an UPDATE.
 */
function shouldRefreshLastUsedAt(apiToken, now) {
  const lastUsedAt = new Date(apiToken.lastUsedAt).getTime();
  // Missing or unparseable: treat as never used, so a corrupt value cannot
  // freeze the column forever.
  if (!Number.isFinite(lastUsedAt)) return true;
  return now.getTime() - lastUsedAt >= LAST_USED_AT_THROTTLE_MS;
}

/**
 * Get user from jwt or fixed token and validate with auth server
 * @param req
 * @param res
 * @param next
 * @returns {Promise<*>}
 */
module.exports = async function getUser(req, res, next) {
  try {
    if (!req.headers['authorization']) {
      return nextWithEmptyUser(req, res, next);
    }

    // Opaque API token path (Bearer osr_…) — bypasses JWT and auth-server round-trip
    const bearerToken = parseBearerToken(req.headers['authorization']);
    if (bearerToken && bearerToken.startsWith('osr_')) {
      return handleApiToken(req, res, next, bearerToken);
    }

    if (
      process.env.API_UPLOAD_LEGACY_AUTH_BYPASS === 'true' &&
      req.headers['authorization']
    ) {
      const isUploadRequest = uploadPathSuffixes.some((path) =>
        req.path.endsWith(path)
      );

      if (isUploadRequest) {
        const payload = {
          userId: '9999999',
          authProvider: 'upload-service',
          exp: Math.floor(Date.now() / 1000) + 5 * 60,
        };
        const uploadJwt = jwt.sign(payload, config.auth.jwtSecret);
        req.headers['authorization'] = `Bearer ${uploadJwt}`;
      }
    }

    let parsedAuthHeader;
    try {
      parsedAuthHeader = parseAuthHeader(req.headers['authorization'], {
        jwtSecret: config && config.auth && config.auth['jwtSecret'],
        fixedAuthTokens:
          config && config.auth && config.auth['fixedAuthTokens'],
      });
    } catch (err) {
      if (!INVALID_TOKEN_ERRORS.includes(err?.name)) throw err;
      return rejectInvalidToken(req, res, next);
    }
    let { userId, isFixed, authProvider, tokenProjectId, issuedAt } =
      parsedAuthHeader;
    let authConfig = await authSettings.config({
      project: req.project,
      useAuth: authProvider,
    });

    if (userId === null || typeof userId === 'undefined') {
      return nextWithEmptyUser(req, res, next);
    }

    let projectId = req.project && req.project.id;

    if (
      tokenProjectId != null &&
      projectId &&
      String(tokenProjectId) !== String(projectId) &&
      String(tokenProjectId) !== String(config.admin.projectId)
    ) {
      console.warn(
        `[${new Date().toISOString()}][auth-middleware] token project mismatch: userId=${userId} claim=${tokenProjectId} project=${projectId} path=${req.originalUrl}`
      );
      return nextWithEmptyUser(req, res, next);
    }

    const userEntity =
      (await getUserInstance({
        authConfig,
        authProvider,
        userId,
        isFixed,
        projectId,
      })) || anonymousUser();

    if (!isFixed && userEntity.idpUser && userEntity.idpUser.identifier) {
      const ownProjectId = tokenOwnProjectId({
        tokenProjectId,
        userEntity,
        userId,
      });
      if (
        String(ownProjectId) !== String(config.admin.projectId) &&
        (await isRevoked({
          db,
          provider: userEntity.idpUser.provider,
          identifier: userEntity.idpUser.identifier,
          issuedAt,
        }))
      ) {
        return rejectInvalidToken(req, res, next);
      }
    }

    req.user = userEntity;
    // lets sensitive self-service changes demand a recent login (fixed tokens have no iat)
    req.sessionIssuedAt = issuedAt;

    return next();
  } catch (error) {
    console.error(
      `[${new Date().toISOString()}][auth-middleware] getUser error: ${error?.message}`
    );
    next(error);
  }
};
module.exports.isApiTokenAuthorizedForProject = isApiTokenAuthorizedForProject;

/**
 * Whether a resolved API-token owner may act on the given (already
 * project-scoped) request. Enforces the token's project binding: a reporting
 * token issued for project A must not be honoured on a request scoped to
 * project B — cross-project reads are the failure mode this guards against.
 * Only a superuser (admin on the admin project) may cross project boundaries,
 * mirroring the JWT auth path. Pure/DB-free so it's unit-testable without a
 * real Sequelize connection.
 * @param {{owner: {projectId:number, role:string}, apiToken: {projectId:number}, reqProjectId: number|undefined}} args
 * @returns {boolean}
 */
function isApiTokenAuthorizedForProject({ owner, apiToken, reqProjectId }) {
  const isSuperUser =
    owner.projectId == config.admin.projectId &&
    ['admin', 'superuser'].includes(owner.role);
  return (
    isSuperUser ||
    (reqProjectId !== undefined &&
      reqProjectId !== null &&
      reqProjectId == apiToken.projectId)
  );
}

/**
 * Authenticate using an opaque API token (osr_…) stored hashed in api_tokens.
 * Skips the auth-server round-trip; loads the owner User directly from DB.
 */
async function handleApiToken(req, res, next, rawToken) {
  try {
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');

    const apiToken = await db.ApiToken.findOne({ where: { tokenHash } });

    // Every token carries an expiry date, so a token without one is rejected
    // just like an expired one (shared helper, fail closed).
    if (!apiToken || isExpired(apiToken)) {
      if (apiToken) {
        // Token exists but is expired: audit the first rejected use
        logExpiredTokenUse(req, apiToken).catch(() => {});
      }
      return nextWithEmptyUser(req, res, next);
    }

    const owner = await db.User.findOne({ where: { id: apiToken.userId } });
    if (!owner) {
      return nextWithEmptyUser(req, res, next);
    }

    // Enforce the token's project binding: stats routes check role only
    // (hasRole(req.user, 'editor')), so without this check a token from one
    // project could read another project's stats. Only superusers (admin on
    // the admin project) may cross project boundaries, mirroring the JWT path.
    if (
      !isApiTokenAuthorizedForProject({
        owner,
        apiToken,
        reqProjectId: req.project && req.project.id,
      })
    ) {
      return nextWithEmptyUser(req, res, next);
    }

    req.user = owner;
    req.apiTokenScope = 'reports';
    // Expose the token identity so the scope guard can attribute blocked-path
    // audit entries to the right token/project.
    req.apiTokenId = apiToken.id;
    req.apiTokenProjectId = apiToken.projectId;

    // Update lastUsedAt asynchronously — do not block the request. Failing to
    // record usage must never fail the request, but it should not be silent
    // either.
    const now = new Date();
    if (shouldRefreshLastUsedAt(apiToken, now)) {
      apiToken.update({ lastUsedAt: now }).catch((err) => {
        console.error(
          `[${new Date().toISOString()}][auth-middleware] could not update lastUsedAt: ${err?.message}`
        );
      });
    }

    return next();
  } catch (err) {
    console.error(
      `[${new Date().toISOString()}][auth-middleware] handleApiToken error: ${err?.message}`
    );
    return nextWithEmptyUser(req, res, next);
  }
}

/**
 * Write a single 'token_expired' audit entry the first time an expired token
 * is used. Expiry itself is passive (no event fires when a token expires), so
 * the first rejected use is the auditable moment. Later uses are not logged
 * again to avoid noise from external tools that keep polling with a dead token.
 */
async function logExpiredTokenUse(req, apiToken) {
  const existing = await db.AuditLog.findOne({
    where: {
      modelName: 'api-token',
      modelId: apiToken.id,
      action: 'token_expired',
    },
  });
  if (existing) return;

  const entry = auditLogService.buildEntry(req, {
    action: 'token_expired',
    modelName: 'api-token',
    modelId: apiToken.id,
    source: 'api',
    statusCode: 401,
  });
  // req.params is not populated at middleware level; take it from the token
  entry.projectId = apiToken.projectId;
  auditLogService.logDirect(entry);
}

/**
 * Continue with empty user if user is not set
 * @param req
 * @param res
 * @param next
 * @returns {*}
 */
// Own role/id, so a polluted Object.prototype can never supply them
function anonymousUser() {
  return { role: 'anonymous', id: null };
}

function nextWithEmptyUser(req, res, next) {
  req.user = anonymousUser();
  return next();
}

function rejectInvalidToken(req, res, next) {
  if (SAFE_METHODS.includes(req.method)) {
    res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
    return nextWithEmptyUser(req, res, next);
  }
  return next(createError(401, 'Invalid or expired token'));
}

function tokenOwnProjectId({ tokenProjectId, userEntity, userId }) {
  if (tokenProjectId != null) return tokenProjectId;
  if (String(userEntity.id) === String(userId)) return userEntity.projectId;
  return config.admin.projectId;
}

/**
 * Get user from api database and auth server and combine to one user object.
 * @param user
 * @param projectConfig
 * @returns {Promise<{}|*>}
 */
async function getUserInstance({
  authConfig,
  authProvider,
  userId,
  isFixed,
  projectId,
}) {
  let dbUser;

  try {
    let where = { id: userId };

    if (!isFixed) {
      if (projectId) {
        where = Object.assign(where, {
          [db.Sequelize.Op.or]: [
            {
              role: 'admin',
              projectId: config.admin.projectId,
            },
            {
              projectId: projectId,
            },
          ],
        });
      } else {
        where.projectId = config.admin.projectId;
        where.role = { [db.Sequelize.Op.in]: ['admin', 'editor'] };
      }
    }

    dbUser = await db.User.findOne({ where });

    if (!dbUser && !isFixed && projectId) {
      let adminUser = await db.User.findOne({
        where: { id: userId, projectId: config.admin.projectId },
      });
      if (
        adminUser &&
        adminUser.idpUser &&
        adminUser.idpUser.identifier &&
        adminUser.idpUser.provider
      ) {
        dbUser = await db.User.findOne({
          where: {
            idpUser: {
              identifier: adminUser.idpUser.identifier,
              provider: adminUser.idpUser.provider,
            },
            projectId: projectId,
          },
          order: [['id', 'ASC']],
        });
      }
    }

    if (isFixed) {
      if (!dbUser.projectId || dbUser.projectId == config.admin.projectId)
        dbUser.role = 'superuser'; // !dbUser.projectId is backwards compatibility
      return dbUser;
    }

    if (!dbUser || !dbUser.idpUser || !dbUser.idpUser.accesstoken) {
      return dbUser;
    }
  } catch (err) {
    console.log(
      `[${new Date().toISOString()}][auth-middleware] getUserInstance error: userId=${userId} projectId=${projectId} error=${err?.message}`
    );
    throw err;
  }

  if (
    dbUser.projectId != projectId &&
    dbUser.projectId == config.admin.projectId
  ) {
    // admin op config.admin.projectId = superuser; use the correct authConfig
    let adminProject = await db.Project.findOne({
      where: { id: config.admin.projectId },
    });
    authConfig = await authSettings.config({
      project: adminProject,
      useAuth: 'default',
    });
  }

  let adapter = authConfig.adapter || 'openstad';
  try {
    if (!adapters[adapter]) {
      adapters[adapter] = await authSettings.adapter({ authConfig });
    }
  } catch (err) {
    console.log(
      `[${new Date().toISOString()}][auth-middleware] adapter init failed: adapter=${authConfig?.adapter || 'unknown'} error=${err?.message}`
    );
  }

  try {
    let service = adapters[adapter].service;

    let userData = await service.fetchUserData({
      authConfig: authConfig,
      accessToken: dbUser.idpUser.accesstoken,
    });

    // spread: merge() would also copy inherited (prototype) keys
    let mergedUser = merge(dbUser, { ...userData });
    if (
      mergedUser.projectId == config.admin.projectId &&
      mergedUser.role == 'admin'
    ) {
      // superusers mogen dingen over projecten heen, mindere goden alleen binnen hun eigen project
      mergedUser.role = 'superuser';
    }

    return mergedUser;
  } catch (err) {
    if (err?.message === 'Auth server rejected access token') {
      console.log(
        `[auth-sync] resetting stale access token for userId=${dbUser?.id || 'unknown'} projectId=${dbUser?.projectId || 'unknown'}`
      );
    } else {
      console.log(
        `[${new Date().toISOString()}][auth-middleware] auth server fetch failed: userId=${dbUser?.id || 'unknown'} error=${err?.message}`
      );
    }
    const resetUser = await resetUserToken(dbUser);
    // the auth server no longer knows this session: do not keep it alive on the stored role
    return REJECTED_SESSION_ERRORS.includes(err?.message) ? null : resetUser;
  }
}

/**
 * Resets external access token in the api database if user exists.
 * This token is used to authorize with the auth server
 * @param user
 * @returns {Promise<{}>}
 */
async function resetUserToken(user) {
  if (!(user && user.update)) return anonymousUser();
  let idpUser = { ...user.idpUser };
  delete idpUser.accesstoken;
  await user.update({
    idpUser,
  });
  return user;
}
