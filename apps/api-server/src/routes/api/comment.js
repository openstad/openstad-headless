const createError = require('http-errors');
const db = require('../../db');
const Sequelize = require('sequelize');
const auth = require('../../middleware/sequelize-authorization-middleware');
const pagination = require('../../middleware/pagination');
const searchInResults = require('../../middleware/search-in-results');
const hasRole = require('../../lib/sequelize-authorization/lib/hasRole');
const requireBodyUserInProject = require('../../lib/require-body-user-in-project');
const commentRequiredRole = require('../../lib/comment-required-role');
const captcha = require('../../lib/captcha');

const express = require('express');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');
const { computeUnsubscribeHash } = require('../../services/userUnsubscribe');
const {
  stripServerManagedFields,
} = require('../../lib/strip-server-managed-fields');
const router = express.Router({ mergeParams: true });

// Spam check (config.comments.captcha): without a solved challenge the API
// answers 428 with a fresh one; the widget solves it and sends the request
// again. Users with skipRole or higher skip the check.
function requireCaptcha(skipRole) {
  return function (req, res, next) {
    const solution = req.body?.[captcha.FIELD];
    if (req.body) delete req.body[captcha.FIELD];
    if (req.project?.config?.comments?.captcha !== true) return next();
    if (hasRole(req.user, skipRole)) return next();
    if (!solution) {
      return res.status(428).json({
        error: 'Spamcontrole nodig',
        captcha: captcha.createChallenge(),
      });
    }
    if (!captcha.verifySolution(solution))
      return next(
        createError(
          400,
          'De controle op spam is niet gelukt. Probeer het opnieuw.'
        )
      );
    return next();
  };
}

// scopes: for all get requests
router
  .all('*', function (req, res, next) {
    req.scope = ['defaultScope', 'includeResource'];
    req.scope.push({ method: ['forProjectId', req.params.projectId] });

    if (req.query.includeRepliesOnComments) {
      req.scope.push({ method: ['includeRepliesOnComments', req.user.id] });
    }

    if (req.query.includeTags) {
      req.scope.push('includeTags');
    }

    if (req.query.includeAllComments) {
      req.scope.push('includeAllComments');
    }

    if (req.query.includeVoteCount) {
      req.scope.push({ method: ['includeVoteCount', 'comment'] });
    }

    if (req.query.includeUserVote) {
      req.scope.push({ method: ['includeUserVote', 'comment', req.user.id] });
    }

    return next();
  })
  .all('*', function (req, res, next) {
    // zoek het resource
    // todo: ik denk momenteel alleen nog gebruikt door create; dus zet hem daar neer
    let resourceId = parseInt(req.params.resourceId) || 0;
    if (!resourceId) return next();
    db.Resource.scope('includeProject')
      .findByPk(resourceId)
      .then((resource) => {
        if (!resource || resource.projectId != req.params.projectId)
          return next(createError(400, 'Resource not found'));
        req.resource = resource;
        return next();
      });
  })
  .all('/:commentId(\\d+)(/vote)?(/yes|/no)?', function (req, res, next) {
    // include one existing comment
    // --------------------------

    var commentId = parseInt(req.params.commentId) || 1;

    let sentiment = req.query.sentiment;
    let where = { id: commentId };

    if (
      sentiment &&
      (sentiment == 'against' ||
        sentiment == 'for' ||
        sentiment == 'no sentiment')
    ) {
      where.sentiment = sentiment;
    }

    db.Comment.scope(...req.scope)
      .findOne({
        where,
      })
      .then((entry) => {
        if (!entry) throw new Error('Comment not found');
        req.results = entry;
        return next();
      })
      .catch(next);
  });

router
  .route('/')

  // list comments
  // --------------
  .get(auth.can('Comment', 'list'))
  .get(pagination.init)
  .get(function (req, res, next) {
    let { dbQuery } = req;

    let resourceId = parseInt(req.params.resourceId) || 0;
    let where = {};
    if (resourceId) {
      where.resourceId = resourceId;
    }
    let sentiment = req.query.sentiment;
    if (
      sentiment &&
      (sentiment == 'against' ||
        sentiment == 'for' ||
        sentiment == 'no sentiment')
    ) {
      where.sentiment = sentiment;
    }

    let onlyIncludeTagIds = req.query.onlyIncludeTagIds || '';

    req.scope.push({ method: ['filterByTags', onlyIncludeTagIds] });

    // Preserve legacy ordering for clients that don't send explicit sort.
    if (!dbQuery.order) {
      dbQuery.order = [['createdAt', 'ASC']];
    }

    if (dbQuery.hasOwnProperty('order')) {
      // Handle vote-count sorting aliases returned by includeVoteCount scope.
      dbQuery.order = dbQuery.order.map(function (sortingQuery) {
        if (sortingQuery[0] === 'yes' || sortingQuery[0] === 'no') {
          return [Sequelize.literal(sortingQuery[0]), sortingQuery[1]];
        }

        return sortingQuery;
      });
    }

    return db.Comment.scope(...req.scope)
      .findAndCountAll({
        where,
        ...dbQuery,
      })
      .then(function (result) {
        req.results = result.rows;
        req.dbQuery.count = result.count;
        return next();
      })
      .catch(next);
  })
  .get(auth.useReqUser)
  .get(
    searchInResults({
      // Real author names are only searchable for moderators.
      searchfields: (req) => [
        'id',
        'resourceId',
        'description',
        'createdAt',
        'sentiment',
        'yes',
        'no',
        'score',
        hasRole(req.user, 'moderator') ? 'user.name' : 'user.displayName',
        'replies.description',
      ],
    })
  )
  .get(pagination.paginateResults)
  .get(function (req, res, next) {
    res.json(req.results);
  })

  // create comment
  // ---------------
  .post(function (req, res, next) {
    // 'member' unless the project lets visitors comment without logging in
    if (!req.user || !req.user.id)
      return next(createError(401, 'Log in om te reageren'));
    if (!hasRole(req.user, commentRequiredRole(req.project)))
      return next(createError(403, 'Je mag niet reageren in dit project'));
    return next();
  })
  .post(auth.can('Comment', 'create'))
  .post(auth.useReqUser)
  .post(requireBodyUserInProject)
  .post(function (req, res, next) {
    if (!req.resource) return next(createError(400, 'Inzending niet gevonden'));
    if (!req.resource.auth.canComment(req.resource))
      return next(createError(400, 'Je kunt niet reageren op deze inzending'));
    return next();
  })
  .post(function (req, res, next) {
    if (!req.body.parentId) return next();
    const rawParentId = req.body.parentId;
    const parentId =
      typeof rawParentId === 'number' || typeof rawParentId === 'string'
        ? Number(rawParentId)
        : NaN;
    if (!Number.isInteger(parentId) || parentId <= 0)
      return next(createError(400, 'Invalid parentId'));
    // The parent must live under the same resource (and thus project).
    db.Comment.scope('defaultScope', 'includeResource')
      .findOne({
        where: { id: parentId, resourceId: req.resource.id },
      })
      .then(function (comment) {
        req.parentComment = comment;
        if (!(comment && comment.can && comment.can('reply', req.user)))
          return next(new Error('You cannot reply to this comment'));
        return next();
      })
      .catch(next);
  })
  // spam check, when the project asks for it; moderators skip it
  .post(requireCaptcha('moderator'))
  .post(rateLimiter(), function (req, res, next) {
    let userId = req.user.id;
    if (hasRole(req.user, 'admin') && req.body.userId) userId = req.body.userId;

    let data = {
      ...stripServerManagedFields(req.body),
      resourceId: req.params.resourceId,
      userId,
    };

    req.confirmation = data.confirmation || false;
    req.confirmationReplies = data.confirmationReplies || false;
    req.widgetId = parseInt(data.widgetId) || null;
    // the widget signals that an address is configured; never fall back to the
    // resource owner then, even if the widget config cannot be resolved
    req.expectsOverwriteAddress = !!data.overwriteEmailAddress;
    req.embeddedUrl = data.embeddedUrl || '';

    delete data.confirmation;
    delete data.confirmationReplies;
    delete data.overwriteEmailAddress;
    delete data.widgetId;
    delete data.embeddedUrl;

    db.Comment.authorizeData(data, 'create', req.user)
      .create(data)
      .then(async (result) => {
        // Handle tags
        let tags = req.body.tags || [];
        if (!Array.isArray(tags)) tags = [tags];
        tags = tags.filter((tag) => !Number.isNaN(parseInt(tag)));
        tags = tags.map((tag) => parseInt(tag));
        tags = tags.filter((value, index) => tags.indexOf(value) === index);
        if (tags.length) {
          await result.setTags(tags);
        }

        const scopes = [
          'defaultScope',
          'includeResource',
          { method: ['includeVoteCount', 'comment'] },
          { method: ['includeUserVote', 'comment', req.user.id] },
        ];

        db.Comment.scope(...scopes)
          .findByPk(result.id)
          .then(function (comment) {
            req.results = comment;
            next();
          })
          .catch(next);
      })
      .catch(next);
  })
  .post(async function (req, res, next) {
    const confirmation = req.confirmation;
    const confirmationReplies = req.confirmationReplies;

    // the recipient comes from the widget config; the request must not pick it
    const widget = req.widgetId
      ? await db.Widget.findOne({
          where: { id: req.widgetId, projectId: req.project.id },
        })
      : null;
    const overwriteEmailAddress =
      widget?.config?.overwriteEmailAddress ||
      widget?.config?.commentsWidget?.overwriteEmailAddress ||
      '';

    let receiver = '';
    let receiverUserId = 0;
    let receiverProjectId = 0;
    let parentComment = '';
    let confirmationSent = undefined;
    let type = '';

    if (confirmation && !req?.results?.parentId) {
      if (overwriteEmailAddress) {
        receiver = overwriteEmailAddress;
      } else if (req.expectsOverwriteAddress) {
        confirmationSent = false;
      } else if (req.results && req.results.resourceId) {
        const resource = await db.Resource.findByPk(req.results.resourceId);
        if (resource && resource.userId) {
          const user = await db.User.findByPk(resource.userId);
          if (user && user.email && user.emailNotificationConsent) {
            receiver = user.email;
            receiverUserId = user.id;
            receiverProjectId = user.projectId;
          } else {
            confirmationSent = false;
          }
        }
      }
    } else if (confirmationReplies) {
      const parentId = req.results.parentId;
      if (parentId) {
        const parentUserId = req?.parentComment?.user?.id || null;
        const parentUser = parentUserId
          ? await db.User.findByPk(parentUserId)
          : null;

        if (
          parentUser &&
          parentUser.emailNotificationConsent &&
          parentUser.email
        ) {
          receiver = parentUser.email;
          receiverUserId = parentUser.id;
          receiverProjectId = parentUser.projectId;
          parentComment = req?.parentComment?.description;
        } else {
          confirmationSent = false;
        }
      }
    }

    if (!!receiver) {
      const hashedUserId = computeUnsubscribeHash(
        receiverUserId,
        receiverProjectId
      );

      const commentData = {
        comment: {
          description: req.results.description,
          sentiment: req.results.sentiment,
          parentId: req.results.parentId,
          createDateHumanized: req.results.createDateHumanized,
          userName: req.results.user ? req.results.user.displayName : '',
          userEmail: req.results.user ? req.results.user.email : '',
        },
        unsubscribeUrl: receiverUserId
          ? `${process.env.URL}/api/project/${receiverProjectId}/user/unsubscribe/${receiverUserId}/${hashedUserId}`
          : '',
        embeddedUrl: req.embeddedUrl || '',
      };

      if (!!parentComment) {
        commentData.comment.parentComment = parentComment;
      }

      try {
        const notificationType =
          confirmation && !req?.results?.parentId
            ? 'notification comment - user'
            : confirmationReplies
              ? 'notification comment reply - user'
              : '';

        if (!notificationType) throw new Error('No valid notification type');

        const notification = await db.Notification.create(
          {
            type: notificationType,
            projectId: req.project.id,
            to: receiver,
            data: commentData,
          },
          { sendInBackground: true }
        );
        req.results.confirmationNotificationId = notification.id;
      } catch (e) {
        console.log('Error sending notification email for comment:', e);
        confirmationSent = undefined;
      }
    }

    try {
      const projectEmailConfig = await db.Project.unscoped().findByPk(
        req.project.id,
        { attributes: ['emailConfig'] }
      );
      if (
        projectEmailConfig?.emailConfig?.notifications
          ?.sendCommentAdminEmail === true
      ) {
        const adminData = {
          resourceId: req.results.resourceId,
          comment: {
            description: req.results.description,
            userName: req.results.user ? req.results.user.displayName : '',
          },
        };
        if (req.results.parentId && req?.parentComment?.description) {
          adminData.parentComment = {
            description: req.parentComment.description,
          };
        }
        db.Notification.create({
          type: 'new comment - admin',
          projectId: req.project.id,
          data: adminData,
        }).catch((err) =>
          console.error('Error sending admin notification for comment:', err)
        );
      }
    } catch (e) {
      console.error('Error sending admin notification for comment:', e);
    }

    req.results.confirmationSent = confirmationSent;
    res.json(req.results.toJSON(req.user));
  });

// bulk delete comments
// ---------
router
  .route('/delete')
  .delete(auth.can('Comment', 'delete'))
  .delete(async function (req, res, next) {
    const ids = req.body.ids;
    if (!Array.isArray(ids) || ids.length === 0) {
      return next(createError(400, 'No ids provided'));
    }
    try {
      const comments = await db.Comment.scope('defaultScope', {
        method: ['forProjectId', req.params.projectId],
      }).findAll({ where: { id: ids } });

      for (const comment of comments) {
        await comment.destroy();
        const childComments = await db.Comment.findAll({
          where: { parentId: comment.id },
        });
        for (const childComment of childComments) {
          await childComment.destroy();
        }
      }

      res.json({
        message: `${comments.length} comment(s) deleted successfully.`,
      });
    } catch (err) {
      next(err);
    }
  });

router
  .route('/:commentId(\\d+)')

  // view comment
  // -------------
  .get(auth.can('Comment', 'view'))
  .get(auth.useReqUser)
  .get(function (req, res, next) {
    res.json(req.results);
  })

  // update comment
  // ---------------
  .put(auth.useReqUser)
  .put(requireBodyUserInProject)
  .put(rateLimiter(), function (req, res, next) {
    var comment = req.results;
    if (!(comment && comment.can && comment.can('update')))
      return next(new Error('You cannot update this comment'));
    // A comment may not be moved under another thread.
    if (req.body.parentId != comment.parentId) delete req.body.parentId;
    comment
      .authorizeData(req.body, 'update')
      .update(req.body)
      .then(async (result) => {
        // Only touch tags when the client sends them; partial updates must not wipe them.
        if (!comment.location && !comment.parentId && 'tags' in req.body) {
          let tags = req.body.tags || [];
          if (!Array.isArray(tags)) tags = [tags];
          tags = tags.filter((tag) => !Number.isNaN(parseInt(tag)));
          tags = tags.map((tag) => parseInt(tag));
          tags = tags.filter((value, index) => tags.indexOf(value) === index);
          await result.setTags(tags);
        }

        res.json(result);
      })
      .catch(next);
  })

  // delete comment
  // --------------
  .delete(auth.useReqUser)
  .delete(async function (req, res, next) {
    const comment = req.results;
    if (!(comment && comment.can && comment.can('delete')))
      return next(new Error('You cannot delete this comment'));

    try {
      await comment.destroy();

      const childComments = await db.Comment.findAll({
        where: { parentId: comment.id },
      });
      for (const childComment of childComments) {
        await childComment.destroy();
      }

      res.json({ comment: 'deleted', replies: 'deleted' });
    } catch (err) {
      next(err);
    }
  });

router
  .route('/:commentId(\\d+)/vote/:opinion(yes|no)?')

  // vote for comment
  // -----------------

  .post(auth.useReqUser)
  // likes from anonymous accounts get the spam check; logged-in members
  // (who confirmed an e-mail address) and up skip it
  .post(requireCaptcha('member'))
  .post(function (req, res, next) {
    var user = req.user;
    var comment = req.results;
    const opinion = req.params.opinion || 'yes';

    if (!(comment && comment.can && comment.can('vote')))
      return next(new Error('You cannot vote for this comment'));

    comment
      .addUserVote(user, req.ip, opinion)
      .then(function (voteRemoved) {
        db.Comment.scope(
          'defaultScope',
          'includeResource',
          { method: ['includeVoteCount', 'comment'] },
          { method: ['includeUserVote', 'comment', req.user.id] }
        )
          .findByPk(comment.id)
          .then(function (comment) {
            req.results = comment;
            return next();
          });
      })
      .catch(next);
  })
  .post(function (req, res, next) {
    res.json(req.results);
    // setTimeout(function() {
    //   res.json(req.results);
    // }, 1000)
  });

module.exports = router;
