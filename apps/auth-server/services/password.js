const Promise = require('bluebird');
const db = require('../db');
const appUrl = process.env.APP_URL;
const randomToken = require('../utils/randomToken');

/**
 *
 */
const getUrl = (user, client, token, redirectUrl) => {
  return `${appUrl}/auth/local/reset?token=${token}&clientId=${client.clientId}&redirect_uri=${redirectUrl}`;
};

exports.formatResetLink = (client, user, redirectUrl) => {
  return new Promise((resolve, reject) => {
    const token = randomToken();

    db.PasswordResetToken.create({
      userId: user.id,
      token: token,
      valid: true,
    })
      .then((resetToken) => {
        const url = getUrl(user, client, resetToken.token, redirectUrl);
        resolve(url);
      })
      .catch((err) => {
        reject(err);
      });
  });
};

exports.invalidateTokensForUser = (userId) => {
  return new Promise((resolve, reject) => {
    if (!userId) {
      resolve();
    } else {
      db.PasswordResetToken.update(
        { valid: false },
        { where: { userId: userId } }
      )
        .then(() => {
          resolve();
        })
        .catch(() => {
          resolve();
        });
    }
  });
};
