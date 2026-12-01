const db = require('../db');

exports.addUser = (req, res, next) => {
  const tokenToQuery = req.body.token ? req.body.token : req.query.token;

  // Only accept a single string value, never a list of candidate tokens
  if (typeof tokenToQuery !== 'string' || !tokenToQuery) {
    return next({
      name: 'LoginTokenNotFound',
      msg: 'No token found.',
      status: 404,
    });
  }
  if (!req.client || !req.client.id) {
    return next({
      name: 'LoginTokenNotFound',
      msg: 'No token found.',
      status: 404,
    });
  }
  const minutes = 60;
  const msForAMinute = 60000;
  const date = new Date();
  const timeAgo = new Date(
    date.setTime(date.getTime() - minutes * msForAMinute)
  );
  db.LoginToken.findOne({
    where: {
      token: tokenToQuery,
      clientId: req.client.id,
      authType: 'Url',
      valid: true,
      createdAt: { [db.Sequelize.Op.gte]: timeAgo },
    },
    order: [['createdAt', 'DESC']],
  })
    .then((token) => {
      if (token) {
        db.User.findOne({ where: { id: token.userId } })
          .then((user) => {
            req.user = user;
            next();
          })
          .catch((err) => {
            next(err);
          });
      } else {
        next({
          name: 'LoginTokenNotFound',
          msg: 'No token found.',
          status: 404,
        });
      }
    })
    .catch((err) => {
      next(err);
    });
};
