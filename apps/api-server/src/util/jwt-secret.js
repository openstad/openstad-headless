const PLACEHOLDER = 'REPLACE THIS VALUE!!';

const isUsableJwtSecret = (secret) =>
  typeof secret === 'string' && secret.trim() !== '' && secret !== PLACEHOLDER;

// Fail loudly at startup: a missing or placeholder secret makes every session token forgeable.
const assertJwtSecret = (secret) => {
  if (!isUsableJwtSecret(secret)) {
    throw new Error(
      '[auth-settings] config.auth.jwtSecret is empty or still the placeholder. Set AUTH_JWTSECRET (API_AUTH_JWTSECRET in docker-compose) to a random secret.'
    );
  }
};

module.exports = { PLACEHOLDER, isUsableJwtSecret, assertJwtSecret };
