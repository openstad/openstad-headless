// A participant follows a resource (idea) or a tag (theme) within one
// project. Following a whole project is deliberately not possible.
// Following is what puts someone on the recipient list of the 'followed - …'
// notifications; whether a mail is actually sent is decided per user by
// services/notification-preferences.js.
const FOLLOW_TARGET_TYPES = ['resource', 'tag'];

module.exports = function (db, sequelize, DataTypes) {
  const Follow = sequelize.define(
    'follow',
    {
      projectId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      targetType: {
        type: DataTypes.ENUM(...FOLLOW_TARGET_TYPES),
        allowNull: false,
      },
      targetId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      tableName: 'follows',
      paranoid: false,
      indexes: [
        {
          unique: true,
          fields: ['userId', 'targetType', 'targetId'],
          name: 'follows_user_target_unique',
        },
        {
          fields: ['projectId', 'targetType', 'targetId'],
          name: 'follows_project_target',
        },
      ],
    }
  );

  Follow.TARGET_TYPES = FOLLOW_TARGET_TYPES;

  Follow.associate = function (models) {
    Follow.belongsTo(models.User, { foreignKey: 'userId', constraints: false });
    Follow.belongsTo(models.Project, {
      foreignKey: 'projectId',
      constraints: false,
    });
  };

  // The routes only ever touch the caller's own rows; these defaults keep the
  // generic authorization middleware closed for everything else.
  Follow.auth = Follow.prototype.auth = {
    listableBy: 'admin',
    viewableBy: 'admin',
    createableBy: 'admin',
    updateableBy: 'admin',
    deleteableBy: 'admin',
  };

  return Follow;
};
