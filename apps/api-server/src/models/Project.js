const Sequelize = require('sequelize');
const createError = require('http-errors');
const merge = require('merge');
const moment = require('moment');
const configField = require('./lib/config-field');
const userHasRole = require('../lib/sequelize-authorization/lib/hasRole');
const authSettings = require('../util/auth-settings');
const { getSafeConfig } = require('./lib/safe-config');
const { INFRA_CONFIG_KEYS } = require('../services/checkHostStatusHelpers');

// Auth provider settings that non-superusers may change (the admin UI ones).
// Everything else under config.auth (clientSecret, serverUrl*, userMapping,
// modulePath, adapter, jwtSecret) is evaluated or trusted by the api-server.
const EDITOR_AUTH_PROVIDER_KEYS = [
  'authTypes',
  'requiredUserFields',
  'requiredUserFieldsLabels',
  'config',
];
const ADMIN_AUTH_PROVIDER_KEYS = [
  ...EDITOR_AUTH_PROVIDER_KEYS,
  'twoFactorRoles',
];
const UNSAFE_KEYS = ['__proto__', 'constructor', 'prototype'];

// Config written by settings pages that the admin panel shows only to admins
// (general, design, users/archiving, data scope, 2FA texts).
const ADMIN_CONFIG_KEYS = ['basicAuth', 'users', 'anonymize', 'dataScope'];
const ADMIN_PROJECT_CONFIG_KEYS = [
  'endDate',
  'projectToggle',
  'lastUrl',
  'projectHasEnded',
  'cssUrl',
  'cssCustom',
];
const ADMIN_AUTH_PROVIDER_CONFIG_KEYS = ['twoFactor', 'configureTwoFactor'];

function stripAuthSecrets(auth) {
  delete auth.jwtSecret;
  for (const group of ['provider', 'adapter']) {
    for (const entry of Object.values(auth[group] || {})) {
      if (!entry || typeof entry !== 'object') continue;
      delete entry.clientSecret;
      for (const nested of ['config', 'client']) {
        if (entry[nested] && typeof entry[nested] === 'object')
          delete entry[nested].clientSecret;
      }
    }
  }
}

function sanitizeAuthWrite(auth, user) {
  const isAdmin = userHasRole(user, 'admin');
  const allowedKeys = isAdmin
    ? ADMIN_AUTH_PROVIDER_KEYS
    : EDITOR_AUTH_PROVIDER_KEYS;
  const provider = {};
  for (const [name, settings] of Object.entries(auth?.provider || {})) {
    if (UNSAFE_KEYS.includes(name) || !settings || typeof settings !== 'object')
      continue;
    provider[name] = {};
    for (const key of allowedKeys) {
      if (key in settings) provider[name][key] = settings[key];
    }
    if (provider[name].config && typeof provider[name].config === 'object') {
      delete provider[name].config.clientId;
      delete provider[name].config.clientSecret;
      // The role assigned to new accounts is synced to the auth client.
      if (!isAdmin) {
        delete provider[name].config.defaultRoleId;
        for (const key of ADMIN_AUTH_PROVIDER_CONFIG_KEYS)
          delete provider[name].config[key];
      }
    }
  }
  return { provider };
}

// userMapping is never writable through the API, for any role.
function stripUserMapping(auth) {
  const copy = { ...auth };
  for (const group of ['provider', 'adapter']) {
    if (!copy[group] || typeof copy[group] !== 'object') continue;
    copy[group] = { ...copy[group] };
    for (const [name, entry] of Object.entries(copy[group])) {
      if (!entry || typeof entry !== 'object') continue;
      const { userMapping, ...rest } = entry;
      copy[group][name] = rest;
    }
  }
  return copy;
}

function authorizeConfig(value, action, user, self) {
  if (!userHasRole(user, 'editor')) return undefined;
  const isSuperuser = userHasRole(user, 'superuser');

  if (action === 'view') {
    if (isSuperuser) return self.config;
    const config = JSON.parse(JSON.stringify(self.config || {}));
    if (config.auth) stripAuthSecrets(config.auth);
    return config;
  }

  if (!value || typeof value !== 'object') return value;
  if (isSuperuser)
    return value.auth
      ? { ...value, auth: stripUserMapping(value.auth) }
      : value;
  const sanitized = { ...value };
  // These select which Kubernetes Ingress and TLS secret the api-server manages
  for (const key of INFRA_CONFIG_KEYS) delete sanitized[key];
  // allowedDomains decides which hosts receive login JWTs, so it is admin-only.
  if (!userHasRole(user, 'admin')) {
    delete sanitized.allowedDomains;
    for (const key of ADMIN_CONFIG_KEYS) delete sanitized[key];
    if (sanitized.project && typeof sanitized.project === 'object') {
      sanitized.project = { ...sanitized.project };
      for (const key of ADMIN_PROJECT_CONFIG_KEYS)
        delete sanitized.project[key];
    }
  }
  if (sanitized.auth) sanitized.auth = sanitizeAuthWrite(value.auth, user);
  return sanitized;
}

module.exports = function (db, sequelize, DataTypes) {
  var Project = sequelize.define(
    'project',
    {
      name: {
        type: DataTypes.STRING(255),
        allowNull: true,
        defaultValue: 'Nieuwe project',
        // Set on the general settings page, which the admin panel shows only to admins.
        auth: {
          updateableBy: 'admin',
        },
      },

      title: {
        type: DataTypes.STRING(255),
        allowNull: true,
        defaultValue: 'Nieuwe project',
      },

      url: {
        type: DataTypes.STRING(255),
        allowNull: null,
        defaultValue: null,
        set(value) {
          this.setDataValue('url', value ? value : null);
        },
        // The project url is an implicit allowed domain for login redirects.
        auth: {
          updateableBy: 'admin',
        },
      },

      config: {
        type: Sequelize.DataTypes.JSON,
        allowNull: false,
        defaultValue: {},
        get: function () {
          let value = this.getDataValue('config');
          return configField.parseConfig('projectConfig', value);
        },
        set: function (value) {
          var currentconfig = this.getDataValue('config');
          value = value || {};
          value = merge.recursive(true, currentconfig, value);
          this.setDataValue(
            'config',
            configField.parseConfig('projectConfig', value)
          );
        },
        auth: {
          viewableBy: 'editor',
          updateableBy: 'editor',
          authorizeData: authorizeConfig,
        },
      },

      safeConfig: {
        type: Sequelize.DataTypes.VIRTUAL,
        get() {
          return getSafeConfig(this.getDataValue('config'));
        },
        set(value) {
          throw new Error('`safeConfig` is a virtual field and cannot be set');
        },
      },

      emailConfig: {
        type: Sequelize.DataTypes.JSON,
        allowNull: false,
        defaultValue: {},
        get: function () {
          let value = this.getDataValue('emailConfig');
          return configField.parseConfig('projectEmailConfig', value);
        },
        set: function (value) {
          var currentconfig = this.getDataValue('emailConfig');
          value = value || {};
          value = merge.recursive(true, currentconfig, value);
          this.setDataValue(
            'emailConfig',
            configField.parseConfig('projectEmailConfig', value)
          );
        },
        // The e-mail settings page in the admin panel is admin-only.
        auth: {
          viewableBy: 'editor',
          updateableBy: 'admin',
        },
      },

      /*
      HostStatus is used for tracking domain status
      For instance, mostly managed by checkHostStatus service
      {
      "ip": true, // means the IP is set to this server
      "ingress": false // if on k8s cluster will try to make a ingress host file if IP address is set properly, k8s cert manager will then try get a let's encrypt cert
      } if
    */
      hostStatus: {
        type: DataTypes.JSON,
        allowNull: false,
        defaultValue: {},
        auth: {
          viewableBy: 'editor',
        },
      },

      areaId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },

      auditIncidentAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
        auth: {
          viewableBy: 'admin',
          updateableBy: 'admin',
        },
      },

      installationUrls: {
        type: DataTypes.VIRTUAL,
        get() {
          return {
            api: process.env.URL ? new URL(process.env.URL).host : '',
            img: process.env.IMAGE_APP_URL
              ? new URL(process.env.IMAGE_APP_URL).host
              : '',
          };
        },
        set(val) {
          throw new Error(
            'installationUrls is a virtual field and cannot be set'
          );
        },
        auth: {
          viewableBy: 'editor',
        },
      },
    },
    {
      defaultScope: {
        attributes: { exclude: ['emailConfig', 'installationUrls'] },
      },

      hooks: {
        beforeValidate: async function (instance, options) {
          try {
            // ik zou verwachten dat je dit met _previousDataValues kunt doen, maar die bevat al de nieuwe waarde
            let current = await db.Project.findOne({
              where: { id: instance.id },
            });

            // on update of projectHasEnded also update isActive of all the parts
            if (
              current &&
              typeof instance.config.project.projectHasEnded != 'undefined' &&
              current.config.project.projectHasEnded !==
                instance.config.project.projectHasEnded
            ) {
              let config = merge.recursive(true, instance.config);
              if (instance.config.project.projectHasEnded) {
                config.votes.isActive = false;
                config.resources.canAddNewResources = false;
                config.comments.canComment = false;
                config.polls.canAddPolls = false;
                config.users.canCreateNewUsers = false;
              } else {
                // commented: do not update these params on unsetting
                // config.votes.isActive = true;
                // config.resources.canAddNewResources = true;
                // config.comments.canComment = false;
                // config.polls.canAddPolls = true;
                // config.users.canCreateNewUsers = true;
              }
              instance.set('config', config);
            }
          } catch (err) {
            console.log(err);
            throw err;
          }
        },

        beforeCreate: function (instance, options) {
          return beforeUpdateOrCreate(instance, options);
        },

        beforeUpdate: function (instance, options) {
          return beforeUpdateOrCreate(instance, options);
        },

        beforeDestroy: async function (instance, options) {
          // project has ended
          if (!(
            instance &&
            instance.config &&
            instance.config.project.projectHasEnded
          ))
            throw Error(
              'Cannot delete an active project - first set the project-has-ended parameter'
            );
          // are all users anonymized
          let found = await db.User.findAll({
            where: {
              projectId: instance.id,
              role: 'member',
            },
          });

          if (found.length > 0)
            throw Error(
              'Cannot delete an active project - first anonymize all users'
            );

          if (instance.url) {
            let config = merge.recursive(true, instance.config);
            config.project.archivedUrl = instance.url;
            instance.set('config', config);
            instance.set('url', null);
            await instance.save({ hooks: false });
          }
        },

        afterCreate: async function (instance, options) {
          if (options.skipDefaultStatuses) return;

          // create default statuses
          await db.Status.create({
            projectId: instance.id,
            name: 'Reageer op deze inzending',
            label: 'Reageer op deze inzending',
            seqnr: 10,
            addToNewResources: true,
            canComment: true,
            editableByUser: true,
          });

          await db.Status.create({
            projectId: instance.id,
            name: 'Deze inzending wordt niet uitgevoerd',
            label: 'Deze inzending wordt niet uitgevoerd',
            seqnr: 20,
            addToNewResources: false,
            canComment: true,
            editableByUser: true,
          });

          await db.Status.create({
            projectId: instance.id,
            name: 'Deze inzending is door naar de stemronde',
            label: 'Deze inzending is door naar de stemronde',
            seqnr: 30,
            addToNewResources: false,
            canComment: true,
            editableByUser: true,
          });

          await db.Status.create({
            projectId: instance.id,
            name: 'Deze inzending wordt uitgevoerd',
            label: 'Deze inzending wordt uitgevoerd',
            seqnr: 40,
            addToNewResources: false,
            canComment: true,
            editableByUser: true,
          });
        },
      },
    }
  );

  async function beforeUpdateOrCreate(instance, options) {
    // If a URL is provided, and no uniqueId is set, generate one
    if (
      instance &&
      instance.url &&
      (!instance.config || !instance.config.uniqueId)
    ) {
      const uniqueId =
        Math.round(new Date().getTime() / 1000) +
        instance.url.replace(/\W/g, '').slice(0, 40);
      instance.set(
        'config',
        merge.recursive(true, instance.config, { uniqueId })
      );
    }
  }

  Project.scopes = function scopes() {
    return {
      excludeConfig: {
        attributes: { exclude: ['config'] },
      },

      includeConfig: {
        attributes: {},
      },

      excludeEmailConfig: {
        attributes: { exclude: ['emailConfig'] },
      },

      includeEmailConfig: {
        attributes: { include: ['emailConfig'] },
      },

      getBasicInformation: {
        attributes: { include: ['safeConfig'] },
      },

      includeInstallationUrls: {
        attributes: { include: ['installationUrls'] },
      },

      includeAreas: {
        include: [
          {
            model: db.Area,
          },
        ],
      },
    };
  };

  Project.associate = function (models) {
    this.hasMany(models.User, { onDelete: 'CASCADE', hooks: true });
    this.hasMany(models.Resource, { onDelete: 'CASCADE', hooks: true });
    this.hasMany(models.Status, { onDelete: 'CASCADE', hooks: true });
    this.hasMany(models.NotificationTemplate, {
      onDelete: 'CASCADE',
      hooks: true,
    });
    this.belongsTo(models.Area, { onDelete: 'CASCADE' });
  };

  Project.prototype.willAnonymizeAllUsers = async function () {
    let self = this;
    let result = {};

    try {
      if (!self.id) throw Error('Project not found');
      const endedFlag = self?.config?.project?.projectHasEnded === true;
      const endDate = self?.config?.project?.endDate;
      const endedByDate =
        !!endDate && moment(endDate).isValid() && moment().isAfter(endDate);

      // Keep the explicit flag as the primary signal, but allow manual
      // anonymization when the configured project end date has already passed.
      if (!endedFlag && !endedByDate)
        throw createError(
          400,
          'Cannot anonymize users on an active project - first set the project-has-ended parameter'
        );

      let users = await db.User.findAll({
        where: {
          projectId: self.id,
          idpUser: { identifier: { [Sequelize.Op.ne]: null } },
        },
      });

      // do not anonymize admins
      result.admins = users.filter((user) => userHasRole(user, 'admin'));
      result.users = users.filter((user) => !userHasRole(user, 'admin'));

      result.externalUserIds = result.users
        .filter((user) => user.idpUser && user.idpUser.identifier)
        .map((user) => user.idpUser.identifier);
    } catch (err) {
      console.log(err);
      throw err;
    }

    return result;
  };

  Project.prototype.doAnonymizeAllUsers = async function (
    usersToAnonymize,
    externalUserIds,
    useAuth = 'default'
  ) {
    // anonymize all users for this project
    let self = this;
    const amountOfUsersPerSecond = 50;
    try {
      // Anonymize users
      let providers = {};

      for (const user of usersToAnonymize) {
        await new Promise((resolve, reject) => {
          setTimeout(async function () {
            try {
              const externalIdentifier = user?.idpUser?.identifier;
              if (externalIdentifier) {
                providers[externalIdentifier] = user.idpUser.provider;
              }
              user.project = self;
              await user.doAnonymize();
              user.project = null;
              resolve();
            } catch (err) {
              reject(err);
            }
          }, 1000 / amountOfUsersPerSecond);
        })
          .then((result) => Promise.resolve())
          .catch(function (err) {
            throw err;
          });
      }

      const externalUserIds = Object.keys(providers);

      for (let externalUserId of externalUserIds) {
        let users = await db.User.findAll({
          where: { idpUser: { identifier: externalUserId } },
        });
        if (users.length == 0) {
          // no api users left for this oauth user; let the oauth server know we dont need this user anymore
          let authConfig = await authSettings.config({
            project: self,
            useAuth: providers[externalUserId],
          });
          let adapter = await authSettings.adapter({ authConfig });
          if (adapter && adapter.service && adapter.service.deleteUser) {
            // TODO: niet getest
            await adapter.service.deleteUser({
              authConfig,
              userData: { id: externalUserId },
            });
          }
        }
      }
    } catch (err) {
      console.log(err);
      throw err;
    }
  };

  Project.prototype.isVoteActive = function () {
    let self = this;
    let voteIsActive = self.config.votes.isActive;
    if (
      (voteIsActive == null || typeof voteIsActive == 'undefined') &&
      self.config.votes.isActiveFrom &&
      self.config.votes.isActiveTo
    ) {
      voteIsActive =
        moment().isAfter(self.config.votes.isActiveFrom) &&
        moment().isBefore(self.config.votes.isActiveTo);
    }
    return voteIsActive;
  };

  Project.auth = Project.prototype.auth = {
    listableBy: 'member',
    viewableBy: 'all',
    createableBy: 'admin',
    updateableBy: 'editor',
    deleteableBy: 'admin',
    canAnonymizeAllUsers: function (user, self) {
      self = self || this;
      if (!user) user = self.auth && self.auth.user;
      if (!user || !user.role) user = { role: 'all' };
      let isValid = userHasRole(user, 'admin', self.id);
      return isValid;
    },
  };

  return Project;
};
