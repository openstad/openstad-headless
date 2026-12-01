const db = require('../../../db');
const { resolveDefaultRoleId } = require('../../../config/auth');
const authCodeConfig = require('../../../config/auth').get('UniqueCode');
const { privilegedRoles } = require('../../../config/roles');
const auditLog = require('../../../middleware/auditLog');
const lockout = require('../../../utils/uniqueCodeLockout');
const stripUserSecrets = require('../../../utils/stripUserSecrets');

const auditMethod = 'uniqueCodeInline';

const auditRequest = (req, user) => ({
  user: user || {},
  ip: req.ip,
  headers: req.headers,
  originalUrl: req.originalUrl,
});

const outputUser = (user) => stripUserSecrets({ ...user.dataValues });

exports.post = async (req, res, next) => {
  const client = req.user;
  const code = req.body && req.body.code;
  const ip = req.body && req.body.ip;

  if (typeof code !== 'string' || !code) {
    return res.status(400).json({ error: 'code_required' });
  }

  if (!(client.authTypes || []).includes('UniqueCode')) {
    return res.status(403).json({ error: 'auth_type_not_allowed' });
  }

  try {
    const scope = await lockout.lockScope({ clientId: client.id, ip });
    if (scope) {
      return res.status(429).json({ error: 'too_many_attempts', scope });
    }

    const uniqueCode = await db.UniqueCode.findOne({
      where: { code, clientId: client.id },
    });

    if (!uniqueCode) {
      await lockout.registerFailure({ clientId: client.id, ip });
      auditLog.logAuthEvent(auditRequest(req), 'login_failed', {
        data: { method: auditMethod },
      });
      return res.status(404).json({ error: 'invalid_code' });
    }

    let isNew = !uniqueCode.userId;
    let userId = uniqueCode.userId;
    let user;

    if (isNew) {
      const created = await db.User.create({});
      const [claimed] = await db.UniqueCode.update(
        { userId: created.id },
        { where: { id: uniqueCode.id, userId: null } }
      );
      if (claimed) {
        user = created;
      } else {
        await created.destroy();
        const current = await db.UniqueCode.findOne({
          where: { id: uniqueCode.id },
        });
        userId = current && current.userId;
        isNew = false;
      }
    }

    if (!user) {
      user = userId && (await db.User.findOne({ where: { id: userId } }));
      if (!user) {
        auditLog.logAuthEvent(auditRequest(req), 'login_failed', {
          data: { method: auditMethod },
        });
        return res.status(404).json({ error: 'invalid_code' });
      }
    }

    const userRole = await db.UserRole.findOne({
      where: { clientId: client.id, userId: user.id },
    });

    if (!userRole) {
      await db.UserRole.create({
        clientId: client.id,
        roleId: resolveDefaultRoleId(client, authCodeConfig.defaultRoleId),
        userId: user.id,
      });
    }

    const role = await user.getRoleForClient(client.id);

    if (privilegedRoles.includes(role)) {
      return res.status(409).json({ error: 'privileged_login_required' });
    }

    auditLog.logAuthEvent(auditRequest(req, user), 'login', {
      data: { method: auditMethod },
    });

    return res.json({ user: outputUser(user), role, isNew });
  } catch (err) {
    return next(err);
  }
};
