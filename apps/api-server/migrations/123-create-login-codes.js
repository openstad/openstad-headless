const { Sequelize } = require('sequelize');

module.exports = {
  async up({ context: queryInterface }) {
    await queryInterface.createTable('login_codes', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      codeHash: {
        type: Sequelize.STRING(64),
        allowNull: false,
      },
      projectId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      authProvider: {
        type: Sequelize.STRING(64),
        allowNull: false,
      },
      jwtExpiresIn: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      expireOnClose: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
      },
      expiresAt: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      consumedAt: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
      },
    });

    await queryInterface.addIndex('login_codes', ['codeHash'], {
      unique: true,
      name: 'login_codes_code_hash_unique',
    });
    await queryInterface.addIndex('login_codes', ['expiresAt'], {
      name: 'login_codes_expires_at',
    });
  },

  async down({ context: queryInterface }) {
    await queryInterface.dropTable('login_codes');
  },
};
