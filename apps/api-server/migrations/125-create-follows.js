const { Sequelize } = require('sequelize');

module.exports = {
  async up({ context: queryInterface }) {
    await queryInterface.createTable('follows', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      projectId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      targetType: {
        type: Sequelize.ENUM('project', 'resource', 'tag'),
        allowNull: false,
      },
      targetId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
      },
    });

    await queryInterface.addIndex(
      'follows',
      ['userId', 'targetType', 'targetId'],
      { unique: true, name: 'follows_user_target_unique' }
    );
    await queryInterface.addIndex(
      'follows',
      ['projectId', 'targetType', 'targetId'],
      { name: 'follows_project_target' }
    );
  },

  async down({ context: queryInterface }) {
    await queryInterface.dropTable('follows');
  },
};
