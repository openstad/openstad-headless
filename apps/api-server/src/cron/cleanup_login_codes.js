const RETENTION_AFTER_EXPIRY_MS = 60 * 60 * 1000;

function createOnTick(database) {
  return async function () {
    if (!database) {
      database = require('../db');
    }

    try {
      const cutoffDate = new Date(Date.now() - RETENTION_AFTER_EXPIRY_MS);
      const deletedCount = await database.LoginCode.destroy({
        where: {
          expiresAt: { [database.Sequelize.Op.lt]: cutoffDate },
        },
      });

      if (deletedCount > 0) {
        console.log(
          `[cron] cleanup_login_codes: deleted ${deletedCount} expired login codes`
        );
      }
    } catch (err) {
      console.error('[cron] cleanup_login_codes error:', err);
    }
  };
}

const cronJob = {
  cronTime: '0 */10 * * * *',
  onTick: createOnTick(),
  onComplete: function () {},
};

cronJob.createOnTick = createOnTick;

module.exports = cronJob;
