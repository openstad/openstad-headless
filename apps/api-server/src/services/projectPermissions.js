const { Op } = require('sequelize');
const db = require('../db');
const hasRole = require('../lib/sequelize-authorization/lib/hasRole');

async function isProjectAdminOrEditor({ user, projectId }) {
  if (hasRole(user, 'superuser')) return true;

  const identifier = user?.idpUser?.identifier;
  const provider = user?.idpUser?.provider;
  if (!identifier || !provider) return false;

  const projectUser = await db.User.findOne({
    where: {
      projectId,
      idpUser: { identifier, provider },
      [Op.or]: [{ role: 'admin' }, { role: 'editor' }],
    },
  });

  return !!projectUser;
}

module.exports = {
  isProjectAdminOrEditor,
};
