// Spam check for forms that visitors can use without logging in.
//
// A self-hosted proof of work in the ALTCHA format (https://altcha.org):
// the API hands out a signed puzzle, the browser spends about a second
// solving it and sends the answer along with the form. No third party, no
// cookies, no keys to configure: it is signed with a secret derived from
// the API's JWT secret, or CAPTCHA_SECRET when that is set.
//
// Challenge: { algorithm, challenge, maxnumber, salt, signature }
//   challenge = sha256(salt + number), number a random integer <= maxnumber
//   signature = hmac-sha256(secret, challenge)
// Solution:   base64(JSON { algorithm, challenge, number, salt, signature })

const crypto = require('crypto');
const config = require('config');

const ALGORITHM = 'SHA-256';
const TTL_SECONDS = 20 * 60;
// about half a second of hashing on average in a browser, a few seconds at most
const MAX_NUMBER = 100000;
const MIN_NUMBER = 10000;
// solved puzzles are remembered until they expire, so an answer works once
const MAX_USED = 100000;

let used = new Map();

function secret() {
  const base =
    process.env.CAPTCHA_SECRET ||
    (config.has('auth.jwtSecret') && config.get('auth.jwtSecret')) ||
    'openstad-captcha';
  return crypto
    .createHmac('sha256', String(base))
    .update('openstad-captcha')
    .digest('hex');
}

const sha256 = (value) =>
  crypto.createHash('sha256').update(value).digest('hex');
const sign = (value) =>
  crypto.createHmac('sha256', secret()).update(value).digest('hex');

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function createChallenge({ now = Date.now(), maxNumber = MAX_NUMBER } = {}) {
  const expires = Math.floor(now / 1000) + TTL_SECONDS;
  const salt = `${crypto.randomBytes(12).toString('hex')}?expires=${expires}`;
  const min = Math.min(MIN_NUMBER, maxNumber);
  const number = crypto.randomInt(min, maxNumber + 1);
  const challenge = sha256(salt + number);
  return {
    algorithm: ALGORITHM,
    challenge,
    maxnumber: maxNumber,
    salt,
    signature: sign(challenge),
  };
}

function parse(payload) {
  if (!payload) return null;
  if (typeof payload === 'object') return payload;
  if (typeof payload !== 'string' || payload.length > 2000) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
  } catch (err) {
    return null;
  }
}

function forget(now) {
  for (const [key, expires] of used) {
    if (expires * 1000 < now) used.delete(key);
  }
  while (used.size >= MAX_USED) used.delete(used.keys().next().value);
}

// true when the payload solves a puzzle we issued, that has not expired and
// has not been used before
function verifySolution(payload, { now = Date.now() } = {}) {
  const solution = parse(payload);
  if (!solution) return false;
  const { algorithm, challenge, number, salt, signature } = solution;
  if (algorithm !== ALGORITHM) return false;
  if (typeof salt !== 'string' || typeof challenge !== 'string') return false;
  if (!Number.isInteger(number) || number < 0) return false;

  const expires = parseInt(
    new URLSearchParams(salt.split('?')[1]).get('expires')
  );
  if (!expires || expires * 1000 < now) return false;
  if (!safeEqual(sign(challenge), signature)) return false;
  if (!safeEqual(sha256(salt + number), challenge)) return false;

  if (used.has(challenge)) return false;
  forget(now);
  used.set(challenge, expires);
  return true;
}

module.exports = {
  FIELD: 'altcha',
  createChallenge,
  verifySolution,
  // tests only
  _reset: () => {
    used = new Map();
  },
};
