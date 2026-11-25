const express = require('express');
const createError = require('http-errors');
const db = require('../../db');
const auth = require('../../middleware/sequelize-authorization-middleware');
const config = require('config');
const merge = require('merge');
const bruteForce = require('../../middleware/brute-force');
const { Op, Sequelize } = require('sequelize');
const pagination = require('../../middleware/pagination');
const hasRole = require('../../lib/sequelize-authorization/lib/hasRole');
const { buildLikeActions } = require('../../lib/vote-actions');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');
const { withDeadlockRetry } = require('../../lib/deadlock-retry');

const router = express.Router({ mergeParams: true });

const userhasModeratorRights = (user) => {
  return hasRole(user, 'admin');
};

const PUBLIC_SORT_FIELDS = ['id', 'createdAt', 'resourceId', 'opinion'];
const MODERATOR_SORT_FIELDS = [
  ...PUBLIC_SORT_FIELDS,
  'userId',
  'ip',
  'checked',
];

// basis validaties
// ----------------
router
  .route('*')

  // bestaat de project config
  .all(function (req, res, next) {
    if (!(req.project && req.project.config && req.project.config.votes)) {
      return next(
        createError(403, 'Project niet gevonden of niet geconfigureerd')
      );
    }
    return next();
  });

router
  .route('*')

  // mag er gestemd worden
  .post(function (req, res, next) {
    if (!req.project.isVoteActive())
      return next(createError(403, 'Stemmen is gesloten'));
    return next();
  })

  // is er een geldige gebruiker
  .all(function (req, res, next) {
    if (req.method == 'GET') return next(); // nvt

    if (!req.user) {
      return next(createError(401, 'Geen gebruiker gevonden'));
    }

    if (!hasRole(req.user, req.project.config.votes.requiredUserRole))
      return next(createError(401, 'Je mag niet stemmen op dit project'));

    return next();
  })

  // closed voting also freezes withdrawing votes (editors and up may still clean up)
  .delete(function (req, res, next) {
    if (!req.project.isVoteActive() && !hasRole(req.user, 'editor'))
      return next(createError(403, 'Stemmen is gesloten'));
    return next();
  })

  // scopes
  .all(function (req, res, next) {
    req.scope = [{ method: ['forProjectId', req.project.id] }];

    if (req.query.includeResource !== undefined) {
      req.scope.push('includeResource');
    }

    return next();
  });

// list all votes or all votes
// ---------------------------
router
  .route('/')

  // mag je de stemmen bekijken
  .get(function (req, res, next) {
    let hasModeratorRights = userhasModeratorRights(req.user);

    if (!(req.project.config.votes.isViewable || hasModeratorRights)) {
      // hier stond` `|| req.user.dataValues.role === 'admin'` maar dat vind ik raar; voor nu haal ik het weg tot er ergens iets alarmeert
      return next(createError(403, 'Stemmen zijn niet zichtbaar'));
    }
    return next();
  })
  .get(pagination.init)
  .get(function (req, res, next) {
    let { dbQuery } = req;
    const hasModeratorRights = userhasModeratorRights(req.user);

    let where = { ...dbQuery.where };
    let voteId = parseInt(req.query.id);
    if (voteId) {
      where.id = voteId;
    }

    let resourceId = parseInt(req.query.resourceId);
    if (resourceId) {
      where.resourceId = resourceId;
    }
    let userId = parseInt(req.query.userId);
    if (userId) {
      // Filtering on another user's id would expose their voting behaviour
      if (!hasModeratorRights && userId !== req.user?.id) {
        return next(
          createError(403, 'Geen toegang tot stemmen van deze gebruiker')
        );
      }
      where.userId = userId;
    }
    let opinion = req.query.opinion;

    if (opinion && (opinion == 'yes' || opinion == 'no')) {
      where.opinion = opinion;
    }

    const ip =
      typeof req.query.ip === 'string' ? req.query.ip.trim() : undefined;
    if (ip && hasModeratorRights) {
      where.ip = { [Op.like]: `%${ip}%` };
    }

    const createdAt =
      typeof req.query.createdAt === 'string'
        ? req.query.createdAt.trim()
        : undefined;
    if (createdAt) {
      const existingAnd = Array.isArray(where[Op.and]) ? where[Op.and] : [];
      where[Op.and] = [
        ...existingAnd,
        Sequelize.where(Sequelize.cast(Sequelize.col('createdAt'), 'CHAR'), {
          [Op.like]: `%${createdAt}%`,
        }),
      ];
    }

    /**
     * In case of no opinion, it's a bug with the likes, dont send them
     * @TODO debug in what case this happens.
     */
    if (req.project.config.votes.voteType === 'likes') {
      where.opinion = {
        [Op.ne]: null,
      };
    }

    const order = [];
    const sortFields = hasModeratorRights
      ? MODERATOR_SORT_FIELDS
      : PUBLIC_SORT_FIELDS;
    if (sortFields.includes(req.query.sortBy)) {
      const direction =
        String(req.query.orderBy).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
      order.push([req.query.sortBy, direction]);
    }

    // The generic ?sort= param (sorting middleware) may only use public columns for non-moderators
    const sortedQuery = { ...dbQuery };
    if (Array.isArray(sortedQuery.order) && !hasModeratorRights) {
      sortedQuery.order = sortedQuery.order.filter(
        (entry) =>
          !Array.isArray(entry) || PUBLIC_SORT_FIELDS.includes(entry[0])
      );
    }
    if (!sortedQuery.order || !sortedQuery.order.length) {
      sortedQuery.order = order;
    }

    if (hasModeratorRights) {
      req.scope.push('includeUser');
    }

    const { page = 0, limit = 0 } = req.query;
    const whereExtras = {};
    if (!!page || !!limit) {
      whereExtras.page = page;
      whereExtras.limit = limit;
    }

    db.Vote.scope(req.scope)
      .findAndCountAll({
        where,
        order,
        ...whereExtras,
        ...sortedQuery,
      })
      .then(function (result) {
        req.results = result.rows;
        req.dbQuery.count = result.count;
        return next();
      })
      .catch(next);
  })
  .get(pagination.paginateResults)
  .get(function (req, res, next) {
    let records = req.results.records || req.results;
    const hasModeratorRights = userhasModeratorRights(req.user);
    records.forEach((entry, i) => {
      let vote = {
        id: entry.id,
        resourceId: entry.resourceId,
        confirmed: entry.confirmed,
        opinion: entry.opinion,
        createdAt: entry.createdAt,
      };

      if (hasModeratorRights) {
        vote.ip = entry.ip;
        vote.createdAt = entry.createdAt;
        vote.checked = entry.checked;
        vote.user = entry.user;

        if (vote.user && vote.user.auth && typeof vote.user.auth === 'object') {
          vote.user.auth = { ...vote.user.auth, user: req.user };
        }
      }
      // userId links votes to public comment authors; only expose it to moderators or the voter
      if (
        hasModeratorRights ||
        (req.user?.id && entry.userId === req.user.id)
      ) {
        vote.userId = entry.userId;
      }

      if (entry.resource) {
        vote.resource = entry.resource;
      }
      records[i] = vote;
    });
    res.json(req.results);
  });

// create votes
// ------------
router.route('/*').post(rateLimiter(), async function (req, res, next) {
  try {
    const result = await withDeadlockRetry(() =>
      db.sequelize.transaction(async (transaction) => {
        const existing = await db.Vote.scope(req.scope).findAll({
          where: { userId: req.user.id },
          transaction,
          lock: true,
          order: [['id', 'ASC']],
        });

        const existingVotes = existing.map((entry) => entry.toJSON());
        const replaceAll = req.query.replaceAll === 'true';

        // Budgeting types always replace the full selection, so 'error' applies without replaceAll
        const replacesSelection =
          replaceAll ||
          ['budgeting', 'budgetingPerTag'].includes(
            req.project.config.votes.voteType
          );

        if (
          replacesSelection &&
          req.project.config.votes.voteType !== 'likes' &&
          req.project.config.votes.withExisting == 'error' &&
          existing &&
          existing.length
        ) {
          throw createError(403, 'Je hebt al gestemd');
        }
        let votes = req.body || [];
        if (!Array.isArray(votes)) votes = [votes];

        votes = votes.map((entry) => ({
          resourceId: parseInt(entry.resourceId, 10),
          opinion: typeof entry.opinion == 'string' ? entry.opinion : null,
          userId: req.user.id,
          confirmed: false,
          confirmReplacesVoteId: null,
          ip: req.ip,
          checked: null,
        }));

        if (req.project.config.votes.withExisting == 'merge' && replaceAll) {
          if (
            existingVotes.find((newVote) =>
              votes.find((oldVote) => oldVote.resourceId == newVote.resourceId)
            )
          ) {
            throw createError(403, 'Je hebt al gestemd');
          }

          votes = votes.concat(
            existingVotes.map((oldVote) => ({
              resourceId: parseInt(oldVote.resourceId, 10),
              opinion:
                typeof oldVote.opinion == 'string' ? oldVote.opinion : null,
              userId: req.user.id,
              confirmed: false,
              confirmReplacesVoteId: null,
              ip: req.ip,
              checked: null,
            }))
          );
        }

        const ids = votes
          .map((entry) => entry.resourceId)
          .sort((a, b) => a - b);
        // Only resources the voter may view are votable (same predicate as the resource list)
        const resources = await db.Resource.scope('defaultScope', {
          method: ['onlyVisible', req.user.id, req.user.role],
        }).findAll({
          where: { id: ids, projectId: req.project.id },
          transaction,
          lock: true,
          order: [['id', 'ASC']],
        });

        if (votes.length != resources.length) {
          throw createError(400, 'Resource niet gevonden');
        }

        for (const resource of resources) {
          if (
            Array.isArray(resource.statuses) &&
            resource.statuses.some(
              (status) => status?.extraFunctionality?.canLike === false
            )
          ) {
            throw createError(403, 'Je kunt niet stemmen op deze inzending');
          }
        }

        if (
          req.project.config.votes.voteType == 'likes' &&
          req.project.config.votes.requiredUserRole == 'anonymous'
        ) {
          for (const vote of votes) {
            const whereClause = {
              ip: vote.ip,
              resourceId: vote.resourceId,
              createdAt: {
                [Op.gte]: db.sequelize.literal('NOW() - INTERVAL 5 MINUTE'),
              },
            };

            if (req.user) {
              whereClause.userId = {
                [Op.ne]: req.user.id,
              };
            }

            const found = await db.Vote.findAll({
              where: whereClause,
              transaction,
              lock: true,
              order: [['id', 'ASC']],
            });

            if (found && found.length > 0) {
              throw createError(403, 'Je hebt al gestemd');
            }
          }
        }

        if (req.project.config.votes.voteType == 'count' && replaceAll) {
          if (
            votes.length < req.project.config.votes.minResources ||
            votes.length > req.project.config.votes.maxResources
          ) {
            console.log(
              `[${new Date().toISOString()}][vote] rejected: reason="Aantal resources klopt niet" submitted=${votes.length} min=${req.project.config.votes.minResources} max=${req.project.config.votes.maxResources} userId=${req.user?.id} projectId=${req.project?.id}`
            );
            throw createError(400, 'Aantal resources klopt niet');
          }
        }

        if (req.project.config.votes.voteType == 'budgeting') {
          let budget = 0;
          votes.forEach((vote) => {
            const resource = resources.find(
              (resource) => resource.id == vote.resourceId
            );
            // Negative budgets would let a selection exceed maxBudget
            if (resource.budget < 0) {
              throw createError(400, 'Budget klopt niet');
            }
            budget += resource.budget;
          });

          if (!(
            budget >= req.project.config.votes.minBudget &&
            budget <= req.project.config.votes.maxBudget
          )) {
            throw createError(400, 'Budget klopt niet');
          }
        }

        let actions = [];
        switch (req.project.config.votes.voteType) {
          case 'likes':
            actions.push(...buildLikeActions(votes, existingVotes));
            break;

          case 'count':
          case 'countPerTag':
            if (replaceAll) {
              votes.map((vote) =>
                actions.push({ action: 'create', vote: vote })
              );
              existingVotes.map((vote) =>
                actions.push({ action: 'delete', vote: vote })
              );
            } else {
              votes.forEach((vote) => {
                let existingVote = existingVotes.find(
                  (entry) => entry.resourceId == vote.resourceId
                );
                if (existingVote) {
                  if (existingVote.opinion == vote.opinion) {
                    actions.push({ action: 'delete', vote: existingVote });
                  } else {
                    existingVote.opinion = vote.opinion;
                    actions.push({ action: 'update', vote: existingVote });
                  }
                } else {
                  actions.push({ action: 'create', vote: vote });
                }
              });

              const maxResources = req.project.config.votes.maxResources;
              const withExisting = req.project.config.votes.withExisting;
              if (maxResources) {
                const createCount = actions.filter(
                  (a) => a.action === 'create'
                ).length;
                const deleteCount = actions.filter(
                  (a) => a.action === 'delete'
                ).length;
                const newTotal =
                  existingVotes.length + createCount - deleteCount;

                if (newTotal > maxResources) {
                  if (withExisting === 'error') {
                    throw createError(
                      403,
                      'Je hebt het maximum aantal stemmen bereikt'
                    );
                  }

                  const excess = newTotal - maxResources;
                  const alreadyHandled = new Set(
                    actions.map((a) => a.vote.id).filter(Boolean)
                  );
                  const candidates = existingVotes
                    .filter((v) => !alreadyHandled.has(v.id))
                    .sort((a, b) => a.id - b.id);

                  for (let i = 0; i < excess && i < candidates.length; i++) {
                    actions.push({ action: 'delete', vote: candidates[i] });
                  }
                }
              }
            }
            break;

          case 'budgeting':
          case 'budgetingPerTag':
            votes.map((vote) => actions.push({ action: 'create', vote: vote }));
            existingVotes.map((vote) =>
              actions.push({ action: 'delete', vote: vote })
            );
            break;
        }

        const promises = actions.map((action) => {
          switch (action.action) {
            case 'create':
              return db.Vote.create(action.vote, { transaction, lock: true });
            case 'update':
              return db.Vote.update(action.vote, {
                where: { id: action.vote.id },
                transaction,
                lock: true,
              });
            case 'delete':
              return db.Vote.destroy({
                where: { id: action.vote.id },
                transaction,
                lock: true,
                individualHooks: true,
              });
          }
        });

        await Promise.all(promises);

        const created = actions.filter((a) => a.action === 'create').length;
        const deleted = actions.filter((a) => a.action === 'delete').length;
        if (created > 0 || deleted > 0) {
          console.log(
            `[${new Date().toISOString()}][vote] ${req.project.config.votes.voteType}: created=${created} deleted=${deleted} userId=${req.user?.id} projectId=${req.project?.id}`
          );
        }

        const resourceIds = votes.map((entry) => entry.resourceId);
        const found = await db.Vote.findAll({
          where: { userId: req.user.id, resourceId: resourceIds },
          transaction,
          lock: true,
          order: [['id', 'ASC']],
        });

        return found.map((entry) => ({
          id: entry.id,
          resourceId: entry.resourceId,
          userId: entry.userId,
          confirmed: entry.confirmed,
          opinion: entry.opinion,
        }));
      })
    );

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router
  .route('/:voteId(\\d+)')
  .all((req, res, next) => {
    var voteId = req.params.voteId;

    // Vote has no projectId column; forProjectId lives in req.scope
    db.Vote.scope(...req.scope)
      .findOne({
        where: { id: voteId },
      })
      .then(function (vote) {
        if (vote) {
          req.results = vote;
        }
        next();
      })
      .catch(next);
  })
  .delete(auth.useReqUser)
  .delete(function (req, res, next) {
    const vote = req.results;
    if (!(vote && vote.can && vote.can('delete', req.user)))
      return next(createError(403, 'You cannot delete this vote'));

    vote
      .destroy()
      .then(() => {
        res.json({ vote: 'deleted' });
      })
      .catch(next);
  });

router
  .route('/:voteId(\\d+)/toggle')
  .all((req, res, next) => {
    var voteId = req.params.voteId;

    // req.scope carries forProjectId; Vote has no projectId column of its own.
    db.Vote.scope(...req.scope)
      .findOne({
        where: { id: voteId },
      })
      .then(function (vote) {
        if (!vote) {
          return next(createError(404, 'Vote not found'));
        }
        req.vote = vote;
        next();
      })
      .catch(next);
  })
  .all(function (req, res, next) {
    // Check the record: canToggle reads self.userId, absent on the class
    if (!req.vote.can('toggle', req.user))
      return next(createError(403, 'You cannot toggle this vote'));
    return next();
  })
  .get(function (req, res, next) {
    var resourceId = req.params.resourceId;
    var vote = req.vote;

    vote
      .toggle()
      .then(function () {
        res.json({
          id: vote.id,
          resourceId: vote.resourceId,
          userId: vote.userId,
          confirmed: vote.confirmed,
          opinion: vote.opinion,
          ip: vote.ip,
          createdAt: vote.createdAt,
          checked: vote.checked,
        });
      })
      .catch(next);
  });

module.exports = router;
