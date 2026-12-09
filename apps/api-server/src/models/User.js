var config = require('config'),
  log = require('debug')('app:user'),
  pick = require('lodash/pick');

const merge = require('merge');

const Password = require('../lib/password');
const sanitize = require('../util/sanitize');
const userHasRole = require('../lib/sequelize-authorization/lib/hasRole');
const defaultCan = require('../lib/sequelize-authorization/mixins/can');
const getExtraDataConfig = require('../lib/sequelize-authorization/lib/getExtraDataConfig');
const roles = require('../lib/sequelize-authorization/lib/roles');
const userRoles = require('../services/userRoles');
const {
  normalizeNotificationSettings,
} = require('../services/notification-preferences');

// For detecting throwaway accounts in the email address validation.
var emailBlackList = require('../../config/mail_blacklist');

function isImageServerUrl(value) {
  let imageServer = process.env.IMAGE_APP_URL;
  if (!imageServer) return false;
  if (!/^https?:\/\//i.test(imageServer))
    imageServer = 'https://' + imageServer;
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      url.hostname === new URL(imageServer).hostname
    );
  } catch (err) {
    return false;
  }
}

module.exports = function (db, sequelize, DataTypes) {
  var User = sequelize.define(
    'user',
    {
      projectId: {
        type: DataTypes.INTEGER,
        defaultValue:
          config.projectId && typeof config.projectId == 'number'
            ? config.projectId
            : null,
      },

      idpUser: {
        type: DataTypes.JSON,
        auth: {
          listableBy: 'admin',
          viewableBy: ['admin', 'owner'],
          createableBy: 'moderator',
          updateableBy: 'admin',
        },
        allowNull: false,
        defaultValue: {},
      },

      role: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'anonymous',
        validate: {
          isIn: {
            args: [
              [
                'unknown',
                'anonymous',
                'member',
                'admin',
                'su',
                'editor',
                'moderator',
                'superAdmin',
              ],
            ],
            msg: 'Unknown user role',
          },
        },
        auth: {
          viewableBy: ['moderator', 'owner'],
          /**
           * In case of setting the role
           * Admin are allowed to set all roles, but moderators only are allowed
           * to set members.
           *
           * @param actionUserRole
           * @param action (c)
           * @param user ()
           * @param self (user model)
           * @param project (project on which model is queried)
           */
          authorizeData: function (
            actionUserRole,
            action,
            user,
            self,
            project
          ) {
            if (!self) return;
            const updateAllRoles = ['admin'];
            const updateMemberRoles = ['moderator'];
            const fallBackRole = 'anonymous';
            const memberRole = 'member';
            // this is the role for User on which action is performed, not of the user doing the update
            actionUserRole = actionUserRole || self.role;
            // by default return anonymous role if none of the conditions are met
            let roleToReturn;
            // only for create and update check if allowed, the other option, view and list
            // for fields no DELETE action exists
            if (action === 'create' || action === 'update') {
              // if user is allowed to update all status
              if (userHasRole(user, updateAllRoles)) {
                roleToReturn = actionUserRole;
                // check if active user is allowed to set user's role to member
              } else if (
                userHasRole(user, updateMemberRoles) &&
                actionUserRole === memberRole
              ) {
                roleToReturn = actionUserRole;
              } else {
                // not allowed: leave the role unchanged instead of demoting
                roleToReturn = undefined;
              }
            } else {
              // view/list: only privileged callers or the user themselves see the real role;
              // everyone else gets a neutral value so roles cannot be harvested/enumerated
              const isPrivileged = userHasRole(user, 'moderator');
              const isSelf =
                !!user &&
                !!self &&
                ((user.id && user.id === self.id) ||
                  (user.idpUser &&
                    self.idpUser &&
                    user.idpUser.identifier &&
                    user.idpUser.identifier === self.idpUser.identifier));
              roleToReturn =
                isPrivileged || isSelf ? actionUserRole : fallBackRole;
            }
            return roleToReturn;
          },
          updateableBy: ['admin'],
        },
      },

      extraData: getExtraDataConfig(DataTypes.JSON, 'users'),

      email: {
        type: DataTypes.STRING(255),
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['editor'],
        },
        allowNull: true,
        defaultValue: null,
        validate: {
          isEmail: {
            msg: 'Geen geldig emailadres',
          },
          notBlackListed: function (email) {
            var match = email && email.match(/^.+@(.+)$/);
            if (match) {
              let domainName = match[1];
              if (domainName in emailBlackList) {
                throw Error(
                  'Graag je eigen emailadres gebruiken; geen tijdelijk account'
                );
              }
            }
          },
        },
      },

      nickName: {
        type: DataTypes.STRING(64),
        allowNull: true,
        defaultValue: null,
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        set: function (value) {
          this.setDataValue('nickName', sanitize.noTags(value));
        },
      },

      projectDisplayName: {
        type: DataTypes.STRING(64),
        allowNull: true,
        defaultValue: null,
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        set: function (value) {
          this.setDataValue('projectDisplayName', sanitize.noTags(value));
        },
      },

      // Profile photo. Public like displayName, so it can be shown next to
      // comments and resources. Only URLs on the image server are accepted.
      avatar: {
        type: DataTypes.STRING(2048),
        allowNull: true,
        defaultValue: null,
        auth: {
          listableBy: 'all',
          viewableBy: 'all',
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        set: function (value) {
          const url = typeof value === 'string' ? value.trim() : '';
          this.setDataValue('avatar', url || null);
        },
        validate: {
          isImageServerUrl(value) {
            if (value && !isImageServerUrl(value)) {
              throw new Error('Ongeldige profielfoto');
            }
          },
        },
      },

      name: {
        type: DataTypes.STRING(64),
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
        set: function (value) {
          this.setDataValue('name', sanitize.noTags(value));
        },
      },

      firstname: {
        type: DataTypes.STRING(64),
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
        set: function (value) {
          this.setDataValue('firstname', sanitize.noTags(value));
        },
      },

      lastname: {
        type: DataTypes.STRING(64),
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
        set: function (value) {
          this.setDataValue('lastname', sanitize.noTags(value));
        },
      },

      listableByRole: {
        type: DataTypes.ENUM(
          'admin',
          'editor',
          'moderator',
          'member',
          'anonymous',
          'all'
        ),
        defaultValue: null,
        auth: {
          viewableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
      },

      detailsViewableByRole: {
        type: DataTypes.ENUM(
          'admin',
          'editor',
          'moderator',
          'member',
          'anonymous',
          'all'
        ),
        defaultValue: null,
        auth: {
          viewableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
      },

      phoneNumber: {
        type: DataTypes.STRING(64),
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['editor', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
        set: function (value) {
          this.setDataValue('phoneNumber', sanitize.noTags(value));
        },
      },

      address: {
        type: DataTypes.STRING(256),
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
        set: function (value) {
          this.setDataValue('address', sanitize.noTags(value));
        },
      },

      city: {
        type: DataTypes.STRING(64),
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
        set: function (value) {
          this.setDataValue('city', sanitize.noTags(value));
        },
      },

      // todo: this is backwards compatibility and should be removed
      fullName: {
        type: DataTypes.VIRTUAL,
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
        },
        get: function () {
          return this.getDataValue('name') || '';
        },
      },

      displayName: {
        type: DataTypes.VIRTUAL,
        allowNull: true,
        defaultValue: null,
        get: function () {
          // this should use project.config.allowUseOfNicknames but that implies loading the project for every time a user is shown which would be too slow
          // therefore createing nicknames is dependendt on project.config.allowUseOfNicknames; once you have created a nickName it will be shown here no matter what
          let projectDisplayName = this.getDataValue('projectDisplayName');
          let nickName = this.getDataValue('nickName');
          let name = this.name;
          return projectDisplayName || nickName || name || undefined;
        },
      },

      postcode: {
        type: DataTypes.STRING(10),
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
        validate: {
          isValidPostcode(value) {
            if (value && !/^\d{4} ?[a-zA-Z]{2}$/.test(value)) {
              throw new Error('Ongeldige postcode');
            }
          },
        },
        set: function (postcode) {
          postcode = postcode != null ? String(postcode).trim() : null;
          this.setDataValue('postcode', postcode);
        },
      },

      lastLogin: {
        type: DataTypes.DATE,
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
        },
        allowNull: false,
        defaultValue: sequelize.fn('now'), // sequelize.NOW does not work
      },

      isNotifiedAboutAnonymization: {
        type: DataTypes.DATE,
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
      },

      emailNotificationConsent: {
        type: DataTypes.BOOLEAN,
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
      },

      // Per-user choices for the notification groups and items defined in
      // services/notification-preferences.js. emailNotificationConsent stays
      // the master switch; missing keys mean 'on'.
      notificationSettings: {
        type: DataTypes.JSON,
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator', 'owner'],
          updateableBy: ['moderator', 'owner'],
        },
        allowNull: true,
        defaultValue: null,
        set: function (value) {
          this.setDataValue(
            'notificationSettings',
            value == null ? null : normalizeNotificationSettings(value)
          );
        },
      },

      privacyConsentAt: {
        type: DataTypes.DATE,
        auth: {
          listableBy: ['moderator', 'owner'],
          viewableBy: ['moderator', 'owner'],
          createableBy: ['moderator'],
          updateableBy: ['moderator'],
        },
        allowNull: true,
        defaultValue: null,
      },
    },
    {
      charset: 'utf8',

      /*	indexes: [{
        fields: ['email'],
        unique: true
        }],*/

      hooks: {
        // onderstaand is een workaround: bij een delete wordt wel de validatehook aangeroepen, maar niet de beforeValidate hook. Dat lijkt een bug.
        beforeValidate: beforeValidateHook,
        beforeDestroy: beforeValidateHook,
      },

      individualHooks: true,

      validate: {
        hasValidUserRole: function () {
          if (this.id !== 1 && this.role === 'unknown') {
            throw new Error("User role 'unknown' is not allowed");
          }
        },
        onlyMembersCanLogin: function () {
          if (this.role === 'unknown' || this.role === 'anonymous') {
            if (this.passwordHash) {
              throw new Error(
                'Anonymous profiles cannot have login credentials'
              );
            }
          }
        },
      },
    }
  );

  User.scopes = function scopes() {
    return {
      byIdpUser: function (identifier, provider) {
        let where = {
          where: {
            idpUser: {
              identifier,
              provider,
            },
          },
        };
        return where;
      },

      includeProject: {
        include: [
          {
            model: db.Project,
          },
        ],
      },

      onlyListable: function (userId, userRole = 'all') {
        // todo: hij kan alleen tegen een enkelvoudige listableBy
        // todo: owner wordt nu altijd toegevoegd, dat moet alleen als die in listableBy staat, maar zie vorige regel
        // todo: gelijkttrekken met Resource.onlyVisible: die is nu exclusive en deze inclusive

        let requiredRole = (this.auth && this.auth.listableBy) || 'all';

        // if requiredRole == all then listableByRole is not relevant and neither is userRole
        if (requiredRole === 'all') return;

        // if requiredRole != all then listableByRole is allowing

        // null should be seen as requiredRole
        let requiredRoleEscaped = sequelize.escape(requiredRole);
        let rolesEscaped = sequelize.escape(roles[userRole]);
        let nullCondition = `${requiredRoleEscaped} IN (${rolesEscaped})`;

        let where;
        if (userId) {
          where = sequelize.or(
            { id: userId }, // owner
            { listableByRole: roles[userRole] || 'none' }, // allow when userRole is good enough
            sequelize.and(
              // or null and userRole is at least requiredRole
              { listableByRole: null },
              sequelize.literal(nullCondition)
            )
          );
        } else {
          where = sequelize.or(
            { listableByRole: roles[userRole] || 'none' }, // allow when userRole is good enough
            sequelize.and(
              // or null and userRole is at least requiredRole
              { listableByRole: null },
              sequelize.literal(nullCondition)
            )
          );
        }

        return { where };
      },

      includeVote: {
        include: [
          {
            model: db.Vote,
          },
        ],
      },

      onlyVisible: function (userId, userRole) {
        if (userId) {
          return {
            where: sequelize.or(
              { id: userId },
              { viewableByRole: 'all' },
              { viewableByRole: roles[userRole] || 'all' }
            ),
          };
        } else {
          return {
            where: sequelize.or(
              { viewableByRole: 'all' },
              { viewableByRole: roles[userRole] || 'all' }
            ),
          };
        }
      },
    };
  };

  User.associate = function (models) {
    this.hasMany(models.Resource, { onDelete: 'CASCADE', hooks: true });
    this.hasMany(models.Vote, { onDelete: 'CASCADE', hooks: true });
    this.hasMany(models.Comment, { onDelete: 'CASCADE', hooks: true });
    this.belongsTo(models.Project, { onDelete: 'CASCADE' });
  };

  User.prototype.authenticate = function (password) {
    var method = 'bcrypt';
    if (!this.passwordHash) {
      log('user %d has no passwordHash', this.id);
      return false;
    } else {
      var hash = JSON.parse(this.passwordHash);
      var result = Password[method].compare(password, hash);
      log(
        'authentication for user %d %s',
        this.id,
        result ? 'succeeded' : 'failed'
      );
      return result;
    }
  };

  User.prototype.isUnknown = function () {
    return userRoles.isUnknown(this.role);
  };

  User.prototype.isAnonymous = function () {
    return userRoles.isAnonymous(this.role);
  };

  User.prototype.isMember = function () {
    return userRoles.isMember(this.role);
  };

  User.prototype.isAdmin = function () {
    return userRoles.isAdmin(this.role);
  };

  User.prototype.isLoggedIn = function () {
    return this.id && this.id !== 1 && this.isMember();
  };

  User.prototype.getUserVoteResourceId = function () {
    let self = this;
    return db.Vote.findOne({ where: { userId: self.id } }).then((vote) => {
      return vote ? vote.resourceId : undefined;
    });
  };

  User.prototype.hasVoted = function () {
    let self = this;
    return db.Vote.findOne({ where: { userId: self.id } }).then((vote) => {
      return vote ? true : false;
    });
  };

  User.prototype.hasConfirmed = function () {
    let self = this;
    return db.Vote.findOne({
      where: { userId: self.id, confirmed: 1, confirmResourceId: null },
    }).then((vote) => {
      return vote ? true : false;
    });
  };

  User.prototype.willAnonymize = async function () {
    // dit is een stuk overzichtelijker met async await, al is dat niet consistent met de rest van de code; sorry daarvoor
    let self = this;
    let result = { user: self };

    try {
      if (self.projectId) {
        self.project = await db.Project.findByPk(self.projectId);
      }

      if (self.project) {
        // wat gaat er allemaal gewijzigd worden
        result.project = self.project;
        result.resources = await self.getResources();
        result.comments = await self.getComments();

        // TODO: for now the check is on active vote but this is wrong; a new 'vote had ended' param should be created
        let voteIsActive = self.project.isVoteActive();
        if (voteIsActive) {
          result.votes = await self.getVotes();
        } else {
          result.votes = [];
        }
      }
    } catch (err) {
      console.log(err);
      throw err;
    }

    return result;
  };

  User.prototype.doAnonymize = async function (
    anonymizeUserName,
    { deleteVotes = true } = {}
  ) {
    let self = this;
    let result = await self.willAnonymize();

    try {
      // anonymize
      if (!self.project) throw Error('Project not found');

      const anonymizedName =
        anonymizeUserName ||
        self?.project?.config?.anonymize?.anonymizeUserName ||
        'Gebruiker is geanonimiseerd';

      await self.update({
        idpUser: {},
        role: 'anonymous',
        extraData: {},
        email: null,
        nickName: null,
        projectDisplayName: null,
        avatar: null,
        notificationSettings: null,
        name: anonymizedName,
        firstname: null,
        lastname: null,
        listableByRole: 'editor',
        detailsViewableByRole: 'editor',
        phoneNumber: null,
        address: null,
        city: null,
        postcode: null,
        lastLogin: '1970-01-01T00:00:00.000Z',
        isNotifiedAboutAnonymization: null,
        updatedAt: new Date(),
      });

      // remove existing votes
      if (deleteVotes && result.votes && result.votes.length) {
        for (const vote of result.votes) {
          await vote.destroy();
        }
      }
    } catch (err) {
      console.log(err);
      throw err;
    }

    return result;
  };

  User.auth = User.prototype.auth = {
    listableBy: 'moderator',
    viewableBy: 'all',
    // User management is admin-only in the admin panel; owners may still edit themselves.
    createableBy: 'admin',
    updateableBy: ['admin', 'owner'],
    deleteableBy: ['admin', 'owner'],

    canCreate: function (user, self) {
      // copy the base functionality
      self = self || this;

      if (!user) user = self.auth && self.auth.user;
      if (!user || !user.role) user = { role: 'all' };

      let valid = userHasRole(
        user,
        self.auth && self.auth.createableBy,
        self.id
      );

      // extra: geen acties op users met meer rechten dan je zelf hebt
      valid = valid && (!self.role || userHasRole(user, self.role));

      return valid;
    },

    canUpdate: function (user, self) {
      // copy the base functionality
      self = self || this;

      if (!user) user = self.auth && self.auth.user;
      if (!user || !user.role) user = { role: 'all' };

      let valid = userHasRole(
        user,
        self.auth && self.auth.updateableBy,
        self.id
      );

      // roles are project-local: only superusers act on users of other projects
      valid = valid && isSameProjectOrSuperuser(user, self);

      // extra: isOwner through user on different project
      valid =
        valid ||
        (self.idpUser &&
          user.idpUser &&
          self.idpUser.identifier &&
          self.idpUser.identifier == user.idpUser.identifier &&
          self.idpUser.provider == user.idpUser.provider);

      // extra: geen acties op users met meer rechten dan je zelf hebt
      valid = valid && userHasRole(user, self.role);

      return valid;
    },

    canDelete: function (user, self) {
      // copy the base functionality
      self = self || this;

      if (!user) user = self.auth && self.auth.user;
      if (!user || !user.role) user = { role: 'all' };

      let valid = userHasRole(
        user,
        self.auth && self.auth.updateableBy,
        self.id
      );

      // extra: admin on different project
      valid = valid && userHasRole(user, 'admin');

      valid = valid && isSameProjectOrSuperuser(user, self);

      // extra: geen acties op users met meer rechten dan je zelf hebt
      valid = valid && userHasRole(user, self.role);

      return valid;
    },
  };

  return User;

  function isSameProjectOrSuperuser(user, self) {
    if (userHasRole(user, 'superuser')) return true;
    if (user.projectId == null || self.projectId == null) return true;
    return user.projectId == self.projectId;
  }

  function beforeValidateHook(instance, options) {
    return new Promise((resolve, reject) => {
      if (instance.projectId && !instance.config) {
        db.Project.findByPk(instance.projectId)
          .then((project) => {
            if (!project) {
              return reject(
                new Error(`Project with ID ${instance.projectId} not found`)
              );
            }
            if (!project.config) {
              return reject(
                new Error(`Project with ID ${instance.projectId} has no config`)
              );
            }

            instance.config = merge.recursive(true, config, project.config);
            return project;
          })
          .then((project) => {
            return resolve();
          })
          .catch((err) => {
            throw err;
          });
      } else {
        instance.config = config;
        return resolve();
      }
    });
  }
};
