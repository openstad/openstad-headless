'use strict';

const { DataTypes } = require('sequelize');

module.exports = (db, sequelize, Sequelize) => {
  let LoginToken = sequelize.define(
    'login_token',
    {
      token: {
        type: DataTypes.STRING,
        allowNull: false,
      },

      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      // Binding: the client, login method and (SMS only) phone number the
      // token was issued for. NULL on tokens issued before these columns existed.
      clientId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },

      authType: {
        type: DataTypes.STRING,
        allowNull: true,
      },

      hashedPhoneNumber: {
        type: DataTypes.STRING,
        allowNull: true,
      },

      valid: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      tableName: 'login_tokens',
    }
  );

  return LoginToken;
};
