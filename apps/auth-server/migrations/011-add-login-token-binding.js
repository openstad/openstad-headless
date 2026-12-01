const { Sequelize } = require('sequelize');

module.exports = {
  async up({ context: queryInterface }) {
    await queryInterface.addColumn('login_tokens', 'clientId', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addColumn('login_tokens', 'authType', {
      type: Sequelize.STRING,
      allowNull: true,
    });
    await queryInterface.addColumn('login_tokens', 'hashedPhoneNumber', {
      type: Sequelize.STRING,
      allowNull: true,
    });
  },

  async down({ context: queryInterface }) {
    await queryInterface.removeColumn('login_tokens', 'hashedPhoneNumber');
    await queryInterface.removeColumn('login_tokens', 'authType');
    await queryInterface.removeColumn('login_tokens', 'clientId');
  },
};
