const db = require('../db');
const generateCode = require('../utils/generateCode');
const Tasks = require('../memoryStorage/tasks');
const { isAdminClient } = require('./admin');

exports.withAll = (req, res, next) => {
  const isExport = req.query.export === 'true';

  const limit = isExport
    ? undefined
    : req.query.limit
      ? parseInt(req.query.limit, 10)
      : 1000;
  const offset = isExport
    ? undefined
    : req.query.offset
      ? parseInt(req.query.offset, 10)
      : 0;

  const search = req.query.search ? req.query.search : false;

  const allowedSortFields = ['id', 'code', 'userId'];
  let sortField = 'id';
  let sortDirection = 'DESC';
  if (req.query.sort) {
    const parts = req.query.sort.split('_');
    const dir = parts.pop().toUpperCase();
    const field = parts.join('_');
    if (allowedSortFields.includes(field) && ['ASC', 'DESC'].includes(dir)) {
      sortField = field;
      sortDirection = dir;
    }
  }

  let where = {
    clientId: req.client.id,
  };

  if (search) {
    where.code = { [db.Sequelize.Op.like]: '%' + search + '%' };
  }

  if (req.query.userId) {
    where.userId = parseInt(req.query.userId, 10);
  }

  db.UniqueCode.findAll({
    where,
    limit,
    offset,
    order: [[sortField, sortDirection]],
  })
    .then((codes) => {
      req.codes = codes;

      return db.UniqueCode.count({ where });
    })
    .then((total) => {
      req.totalCodeCount = total;
      next();
    })
    .catch((err) => {
      next(err);
    });
};

exports.withOne = (req, res, next) => {
  const codeId = req.body.codeId ? req.body.codeId : req.params.codeId;
  const where = { id: codeId };
  if (!isAdminClient(req.user)) where.clientId = req.user?.id;

  db.UniqueCode.findOne({ where })
    .then((code) => {
      if (!code) {
        const err = new Error('Unique code not found');
        err.status = 404;
        return next(err);
      }
      req.code = code;
      next();
    })
    .catch((err) => {
      next(err);
    });
};

// Upper bound for one generation request
const MAX_CODES_PER_REQUEST = 10000;
exports.MAX_CODES_PER_REQUEST = MAX_CODES_PER_REQUEST;

exports.create = async (req, res, next) => {
  const amountOfCodes = Number(req.query.amount ?? 1);

  if (
    !Number.isInteger(amountOfCodes) ||
    amountOfCodes < 1 ||
    amountOfCodes > MAX_CODES_PER_REQUEST
  ) {
    const err = new Error(
      `amount must be an integer between 1 and ${MAX_CODES_PER_REQUEST}`
    );
    err.status = 400;
    return next(err);
  }

  const amountOfCodesPerSecond = 250; // TODO: configurable

  try {
    // use tasks to keep track of the process
    let task = await Tasks.save(null, { amountOfCodes, generatedCodes: 0 });
    let taskId = (req.taskId = task.taskId);

    // go on with response now; creating codes is done in the background
    next(null, { taskId });

    // create codes; an insert error ends the task and is stored on it, never rethrown
    for (let i = 0; i < amountOfCodes; i++) {
      await new Promise((resolve) =>
        setTimeout(resolve, 1000 / amountOfCodesPerSecond)
      );
      try {
        await db.UniqueCode.create({
          code: generateCode(),
          clientId: req.client.id,
        });
        task.generatedCodes++;
        await Tasks.save(taskId, task);
      } catch (err) {
        task.error = err.message;
        await Tasks.save(taskId, task);
        return;
      }
    }
  } catch (err) {
    console.error('[unique-code] code generation failed:', err.message);
  }
};

exports.reset = (req, res, next) => {
  const { userId } = req.body;

  req.code
    .update({ userId: null })
    .then((code) => {
      next();
    })
    .catch((err) => {
      console.log('update err', err);
      next(err);
    });
};

exports.deleteOne = (req, res, next) => {
  req.code
    .destroy()
    .then(() => {
      next();
    })
    .catch((err) => {
      next(err);
    });
};
