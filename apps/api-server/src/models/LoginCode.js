module.exports = function (db, sequelize, DataTypes) {
  let LoginCode = sequelize.define(
    'login_code',
    {
      codeHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
      },
      projectId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      authProvider: {
        type: DataTypes.STRING(64),
        allowNull: false,
      },
      jwtExpiresIn: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      expireOnClose: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      consumedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'login_codes',
      paranoid: false,
      updatedAt: false,
      indexes: [
        {
          unique: true,
          fields: ['codeHash'],
          name: 'login_codes_code_hash_unique',
        },
        {
          fields: ['expiresAt'],
          name: 'login_codes_expires_at',
        },
      ],
    }
  );

  LoginCode.auth = LoginCode.prototype.auth = {
    listableBy: 'none',
    viewableBy: 'none',
    createableBy: 'none',
    updateableBy: 'none',
    deleteableBy: 'none',
  };

  return LoginCode;
};
