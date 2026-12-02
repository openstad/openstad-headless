const sanitize = require('../util/sanitize');

module.exports = function (db, sequelize, DataTypes) {
  const Widget = sequelize.define(
    'widgets',
    {
      type: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
          notEmpty: true,
        },
      },
      description: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      config: {
        type: DataTypes.JSON,
        default: {},
        allowNull: false,
      },
    },
    {
      hooks: {
        // Several widget types render rawInput as raw HTML, so sanitize it on every write path regardless of type.
        beforeSave: function (widget) {
          const config = widget.config;
          if (
            config &&
            typeof config === 'object' &&
            typeof config.rawInput === 'string'
          ) {
            widget.config = {
              ...config,
              rawInput: sanitize.rawInput(config.rawInput),
            };
          }
        },
      },
    }
  );

  Widget.auth = Widget.prototype.auth = {
    listableBy: 'all',
    viewableBy: 'all',
    createableBy: 'editor',
    updateableBy: ['editor', 'owner'],
    // The admin panel shows the delete button to admins only.
    deleteableBy: 'admin',
  };

  Widget.scopes = function scopes() {
    return {};
  };

  Widget.associate = function (models) {
    this.belongsTo(models.Project, {
      foreignKey: {
        allowNull: false,
      },
      onDelete: 'cascade',
    });

    this.hasMany(models.Submission, {
      foreignKey: {
        name: 'widgetId',
        onDelete: 'NULL',
        onUpdate: 'CASCADE',
      },
    });
  };
  return Widget;
};
