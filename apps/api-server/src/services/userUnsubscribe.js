/**
 * User unsubscribe-link service.
 *
 * Signs an email-unsubscribe link with HMAC-SHA256 over `{userId}.{projectId}`,
 * keyed by USER_ID_SALT. Links sent before carry the md5 of
 * `{salt}.{userId}.{projectId}` and stay valid. Extracted from
 * routes/api/user.js (#1640). Pure: salt defaults to env so the controller can
 * call it with just ids, while tests pass an explicit salt.
 */
const crypto = require('crypto');

function computeUnsubscribeHash(
  userId,
  projectId,
  salt = process.env.USER_ID_SALT
) {
  return crypto
    .createHmac('sha256', `${salt}`)
    .update(`${userId}.${projectId}`)
    .digest('hex');
}

function computeLegacyUnsubscribeHash(
  userId,
  projectId,
  salt = process.env.USER_ID_SALT
) {
  const hash = crypto.createHash('md5');
  hash.update(`${salt}.${userId}.${projectId}`);
  return hash.digest('hex');
}

function safeEqual(given, expected) {
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function isValidUnsubscribeHash(
  userId,
  projectId,
  hash,
  salt = process.env.USER_ID_SALT
) {
  if (typeof hash !== 'string' || !hash) return false;
  return [computeUnsubscribeHash, computeLegacyUnsubscribeHash].some(
    (compute) => safeEqual(hash, compute(userId, projectId, salt))
  );
}

module.exports = {
  computeUnsubscribeHash,
  computeLegacyUnsubscribeHash,
  isValidUnsubscribeHash,
};
