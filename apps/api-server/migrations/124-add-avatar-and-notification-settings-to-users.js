const { Sequelize } = require('sequelize');

module.exports = {
  async up({ context: queryInterface }) {
    await queryInterface.addColumn('users', 'avatar', {
      type: Sequelize.STRING(2048),
      allowNull: true,
      defaultValue: null,
      after: 'projectDisplayName',
    });
    await queryInterface.addColumn('users', 'notificationSettings', {
      type: Sequelize.JSON,
      allowNull: true,
      defaultValue: null,
      after: 'emailNotificationConsent',
    });
  },

  async down({ context: queryInterface }) {
    await queryInterface.removeColumn('users', 'notificationSettings');
    await queryInterface.removeColumn('users', 'avatar');
  },
};
