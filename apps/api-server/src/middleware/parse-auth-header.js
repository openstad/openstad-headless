const jwt = require('jsonwebtoken');
const { isUsableJwtSecret } = require('../util/jwt-secret');

function parseAuthHeader(authorizationHeader, { jwtSecret, fixedAuthTokens }) {
  if (authorizationHeader.match(/^bearer /i)) {
    const claims = parseJwt(authorizationHeader, jwtSecret);
    if (claims && claims.pending) {
      return {};
    }
    return claims && claims.userId
      ? {
          userId: claims.userId,
          authProvider: claims.authProvider,
          tokenProjectId: claims.projectId,
          issuedAt: claims.iat,
        }
      : {};
  }

  if (fixedAuthTokens) {
    const token = fixedAuthTokens.find(
      (token) => token.token === authorizationHeader
    );
    if (token) {
      return {
        userId: token.userId,
        isFixed: true,
        authProvider: token.authProvider,
      };
    }
  }

  return {};
}

function parseJwt(authorizationHeader, jwtSecret) {
  let token = authorizationHeader.replace(/^bearer /i, '');
  // never verify against an empty or placeholder secret
  if (!isUsableJwtSecret(jwtSecret)) {
    throw new jwt.JsonWebTokenError('jwt secret not configured');
  }
  try {
    return jwt.verify(token, jwtSecret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      console.error(
        `[${new Date().toISOString()}][auth-middleware] JWT expired: expiredAt=${err.expiredAt?.toISOString?.() || 'unknown'}`
      );
    } else {
      console.error(
        `[${new Date().toISOString()}][auth-middleware] JWT verification failed: ${err.name}: ${err.message}`
      );
    }
    throw err;
  }
}

module.exports = { parseAuthHeader, parseJwt };
