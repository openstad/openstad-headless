const db = require('../db');
const generateCode = require('../utils/generateCode');
const Tasks = require('../memoryStorage/tasks');
const { isAdminClient } = require('./admin');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');

// The validation endpoint answers whether a code exists, so cap guessing per IP.
// Internal (api-server) calls come from a private IP and are skipped by the limiter.
exports.validateLimiter = rateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { data: null },
});

exports.withAll = (req, res, next) => {
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 1000;
  const offset = req.query.offset ? parseInt(req.query.offset, 10) : 0;
  const search = req.query.search ? req.query.search : false;

  let where = { deletedAt: null, clientId: req.client.id };

  if (search) {
    where.code = { [db.Sequelize.Op.like]: '%' + search + '%' };
  }

  db.AccessCode.findAll({ where, limit, offset, order: [['id', 'DESC']] })
    .then((codes) => {
      req.codes = codes;

      return db.AccessCode.count({ where: { clientId: req.client.id } });
    })
    .then((total) => {
      req.totalCodeCount = total;
      next();
    })
    .catch((err) => {
      next(err);
    });
};

// Only a plain string code that belongs to the given client counts.
exports.codeExistsForClient = async (code, clientDbId) => {
  if (typeof code !== 'string' || !code || !clientDbId) return false;
  const codeObj = await db.AccessCode.findOne({
    where: { code, clientId: clientDbId, deletedAt: null },
  });
  return !!codeObj;
};

exports.validate = async (req, res, next) => {
  const codeId = req.body.codeId ? req.body.codeId : req.params.codeId;
  const clientId = req.body.clientId;

  try {
    if (typeof codeId !== 'string' || typeof clientId !== 'string') {
      return res.json({ data: null });
    }

    const client = await db.Client.findOne({ where: { clientId } });
    const exists = await exports.codeExistsForClient(codeId, client?.id);
    res.json({ data: exists ? codeId : null });
  } catch (err) {
    res.json({ data: null });
  }
};

exports.create = async (req, res, next) => {
  const newCode = req.query.code;
  if (!newCode) {
    return next(new Error('No code provided'));
  }

  db.AccessCode.create({
    code: newCode,
    clientId: req.client.id,
  })
    .then((code) => {
      req.code = code;
      next();
    })
    .catch((err) => {
      console.log('create err', err);
      next(err);
    });
};

exports.deleteOne = (req, res, next) => {
  const codeId = req.body.codeId ? req.body.codeId : req.params.codeId;
  const where = { id: codeId };
  if (!isAdminClient(req.user)) where.clientId = req.user?.id;

  db.AccessCode.findOne({ where })
    .then((code) => {
      if (!code) {
        const err = new Error('Access code not found');
        err.status = 404;
        throw err;
      }

      code.update({ deletedAt: new Date() });
      return;
    })
    .then(() => {
      next();
    })
    .catch((err) => {
      next(err);
    });
};
