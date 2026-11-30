const crypto = require('crypto');
const { parseLoginCode } = require('@openstad-headless/lib/login-code');
const inlineLogin = require('../adapter/openstad/inline-login');
const db = require('../db');
const authSettings = require('../util/auth-settings');

const CODE_TTL_SECONDS = 120;

const isPositiveInteger = (value) => Number.isInteger(value) && value > 0;

const hashLoginCode = (code) =>
  crypto.createHash('sha256').update(code).digest('hex');

const assertValidInput = ({
  projectId,
  userId,
  authProvider,
  jwtExpiresIn,
  expireOnClose,
}) => {
  const invalid = [
    !isPositiveInteger(projectId) && 'projectId',
    !isPositiveInteger(userId) && 'userId',
    !(typeof authProvider === 'string' && authProvider) && 'authProvider',
    !isPositiveInteger(jwtExpiresIn) && 'jwtExpiresIn',
    typeof expireOnClose !== 'boolean' && 'expireOnClose',
  ].filter(Boolean);
  if (invalid.length > 0) {
    throw new Error(
      `Cannot create a login code, invalid: ${invalid.join(', ')}`
    );
  }
};

const createLoginCode = async (input) => {
  assertValidInput(input);
  const { projectId, userId, authProvider, jwtExpiresIn, expireOnClose } =
    input;
  const code = `olc1_${projectId}_${crypto.randomBytes(32).toString('base64url')}`;
  await db.LoginCode.create({
    codeHash: hashLoginCode(code),
    projectId,
    userId,
    authProvider,
    jwtExpiresIn,
    expireOnClose,
    expiresAt: new Date(Date.now() + CODE_TTL_SECONDS * 1000),
    consumedAt: null,
  });
  return code;
};

const signSessionJwt = ({ row, jwtSecret }) => {
  if (!jwtSecret) {
    throw new Error(
      `Cannot sign a session jwt for login code ${row.id}: no jwtSecret`
    );
  }
  return inlineLogin.mintJwt({
    authConfig: { provider: row.authProvider, jwtSecret },
    userId: row.userId,
    projectId: row.projectId,
    expiresIn: row.jwtExpiresIn,
    issuedAt: Math.floor(row.createdAt.getTime() / 1000),
  });
};

const refusal = (reason) => ({ ok: false, reason });

const consumeLoginCode = async ({ code, project }) => {
  const parsed = parseLoginCode(code);
  if (!parsed) return refusal('malformed');
  if (parsed.projectId !== project.id) return refusal('project_mismatch');

  return db.sequelize.transaction(async (transaction) => {
    const row = await db.LoginCode.findOne({
      where: { codeHash: hashLoginCode(code) },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!row) return refusal('unknown');
    if (row.projectId !== project.id) return refusal('project_mismatch');
    if (row.consumedAt) return refusal('used');
    if (row.expiresAt.getTime() <= Date.now()) return refusal('expired');

    const authConfig = await authSettings.config({
      project,
      useAuth: row.authProvider,
    });
    const token = await signSessionJwt({
      row,
      jwtSecret: authConfig.jwtSecret,
    });
    await row.update({ consumedAt: new Date() }, { transaction });
    return { ok: true, jwt: token, expireOnClose: row.expireOnClose };
  });
};

module.exports = {
  CODE_TTL_SECONDS,
  consumeLoginCode,
  createLoginCode,
  hashLoginCode,
  parseLoginCode,
};
