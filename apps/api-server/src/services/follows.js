// Follows: looking up what is followed, and mailing the followers.
//
// Mails only go to people who clicked 'volgen' themselves; nobody is made a
// follower automatically. Each recipient's notification preferences decide
// whether the mail is actually sent.
const { Op } = require('sequelize');
const db = require('../db');
const { wantsNotification } = require('./notification-preferences');
const { detailUrlsFor, absoluteUrl } = require('./resource-detail-urls');
const {
  buildUnsubscribeUrl,
  buildResourceRedirectUrl,
} = require('../lib/modbreak-notifications');

const FOLLOWED_NEW_RESOURCE = 'followed - new resource';
const FOLLOWED_NEW_COMMENT = 'followed - new comment';
const FOLLOWED_STATUS_CHANGE = 'followed - status change';

const VISIBLE_ROLES = [null, 'all', 'anonymous', 'member'];

// Published, not spam, readable by an ordinary participant.
function isVisibleToMembers(resource) {
  return (
    !!resource &&
    !!resource.publishDate &&
    !resource.isSpam &&
    VISIBLE_ROLES.includes(resource.viewableByRole ?? null)
  );
}

function describeProject(project) {
  return project ? { id: project.id, name: project.name } : null;
}

function describeResource(resource) {
  return resource ? { id: resource.id, title: resource.title } : null;
}

function describeTag(tag) {
  return tag
    ? { id: tag.id, name: tag.label || tag.name, type: tag.type }
    : null;
}

const RESOURCE_ATTRIBUTES = [
  'id',
  'projectId',
  'userId',
  'title',
  'publishDate',
  'isSpam',
  'viewableByRole',
];

/**
 * The thing a user wants to follow, or null if it does not exist in this
 * project or the user may not see it.
 */
async function findFollowTarget({ projectId, user, targetType, targetId }) {
  if (targetType === 'project') {
    if (targetId !== Number(projectId)) return null;
    return describeProject(
      await db.Project.findByPk(projectId, { attributes: ['id', 'name'] })
    );
  }
  if (targetType === 'resource') {
    const resource = await db.Resource.unscoped().findOne({
      where: { id: targetId, projectId },
      attributes: RESOURCE_ATTRIBUTES,
    });
    if (!resource) return null;
    const own = user && resource.userId === user.id;
    if (!own && !isVisibleToMembers(resource)) return null;
    return describeResource(resource);
  }
  if (targetType === 'tag') {
    const tag = await db.Tag.unscoped().findOne({
      where: { id: targetId, projectId: [Number(projectId), 0] },
      attributes: ['id', 'name', 'label', 'type'],
    });
    return describeTag(tag);
  }
  return null;
}

/**
 * Names for a list of follows, keyed `${targetType}:${targetId}`. Deleted or
 * hidden targets are left out.
 */
async function loadFollowTargets(projectId, follows) {
  const idsOf = (type) =>
    follows.filter((f) => f.targetType === type).map((f) => f.targetId);
  const targets = new Map();

  if (idsOf('project').length) {
    const project = await db.Project.findByPk(projectId, {
      attributes: ['id', 'name'],
    });
    if (project) targets.set(`project:${project.id}`, describeProject(project));
  }

  const resourceIds = idsOf('resource');
  if (resourceIds.length) {
    const resources = await db.Resource.unscoped().findAll({
      where: { id: resourceIds, projectId },
      attributes: RESOURCE_ATTRIBUTES,
    });
    const userIds = new Set(
      follows.filter((f) => f.targetType === 'resource').map((f) => f.userId)
    );
    for (const resource of resources) {
      if (isVisibleToMembers(resource) || userIds.has(resource.userId)) {
        targets.set(`resource:${resource.id}`, describeResource(resource));
      }
    }
  }

  const tagIds = idsOf('tag');
  if (tagIds.length) {
    const tags = await db.Tag.unscoped().findAll({
      where: { id: tagIds, projectId: [Number(projectId), 0] },
      attributes: ['id', 'name', 'label', 'type'],
    });
    for (const tag of tags) targets.set(`tag:${tag.id}`, describeTag(tag));
  }

  return targets;
}

/**
 * Followers of any of the given targets who want this notification type.
 * Returns [{ user, follow }], one per e-mail address.
 */
async function resolveFollowers({ projectId, targets, type, excludeUserIds }) {
  if (!targets.length) return [];
  const follows = await db.Follow.findAll({
    where: {
      projectId,
      [Op.or]: targets.map(({ targetType, targetId }) => ({
        targetType,
        targetId,
      })),
    },
    order: [['id', 'ASC']],
  });
  const exclude = new Set((excludeUserIds || []).filter(Boolean));
  const userIds = [
    ...new Set(follows.map((f) => f.userId).filter((id) => !exclude.has(id))),
  ];
  if (!userIds.length) return [];

  const users = await db.User.unscoped().findAll({
    where: { id: userIds, projectId },
    attributes: [
      'id',
      'projectId',
      'email',
      'emailNotificationConsent',
      'notificationSettings',
    ],
  });

  const seenEmails = new Set();
  const recipients = [];
  for (const user of users) {
    if (!wantsNotification(user, type)) continue;
    const email = user.email.trim().toLowerCase();
    if (seenEmails.has(email)) continue;
    seenEmails.add(email);
    recipients.push({
      user,
      follow: follows.find((f) => f.userId === user.id),
    });
  }
  return recipients;
}

async function resourceUrl(project, resourceId) {
  try {
    const urls = await detailUrlsFor({ project, resourceIds: [resourceId] });
    const fromTags = urls.get(resourceId);
    if (fromTags) return fromTags;
  } catch (err) {
    // fall through to the project-wide setting
  }
  const path =
    project?.emailConfig?.notifications?.modBreakNotificationResourcePath;
  return (
    buildResourceRedirectUrl(project, path, resourceId) ||
    absoluteUrl('/', project) ||
    ''
  );
}

async function sendToFollowers({ projectId, recipients, type, data }) {
  for (const { user, follow } of recipients) {
    try {
      await db.Notification.create({
        type,
        projectId,
        to: user.email,
        data: {
          ...data,
          userId: user.id,
          followTargetType: follow?.targetType,
          unsubscribeUrl: buildUnsubscribeUrl({ userId: user.id, projectId }),
        },
      });
    } catch (err) {
      console.error(
        `Failed to send '${type}' to follower ${user.id} in project ${projectId}:`,
        err
      );
    }
  }
}

async function loadProject(projectId) {
  return db.Project.scope('includeEmailConfig').findByPk(projectId);
}

async function loadResource(projectId, resourceId) {
  return db.Resource.unscoped().findOne({
    where: { id: resourceId, projectId },
    attributes: RESOURCE_ATTRIBUTES,
    include: [
      { model: db.Tag, attributes: ['id'], through: { attributes: [] } },
    ],
  });
}

/**
 * A resource was published: mail the followers of the project and of its
 * tags.
 */
async function notifyFollowersOfNewResource({ projectId, resourceId }) {
  try {
    const resource = await loadResource(projectId, resourceId);
    if (!isVisibleToMembers(resource)) return;
    const targets = [
      { targetType: 'project', targetId: Number(projectId) },
      ...(resource.tags || []).map((tag) => ({
        targetType: 'tag',
        targetId: tag.id,
      })),
    ];
    const recipients = await resolveFollowers({
      projectId,
      targets,
      type: FOLLOWED_NEW_RESOURCE,
      excludeUserIds: [resource.userId],
    });
    if (!recipients.length) return;
    const project = await loadProject(projectId);
    await sendToFollowers({
      projectId,
      recipients,
      type: FOLLOWED_NEW_RESOURCE,
      data: {
        resourceId: resource.id,
        redirectUrl: await resourceUrl(project, resource.id),
      },
    });
  } catch (err) {
    console.error(
      `Failed to notify followers of new resource ${resourceId}:`,
      err
    );
  }
}

/**
 * A comment was placed: mail the followers of the resource, except the
 * people in `excludeUserIds` (the author of the comment and whoever already
 * got a direct mail about it).
 */
async function notifyFollowersOfComment({
  projectId,
  resourceId,
  comment,
  excludeUserIds = [],
}) {
  try {
    const resource = await loadResource(projectId, resourceId);
    if (!isVisibleToMembers(resource)) return;
    const recipients = await resolveFollowers({
      projectId,
      targets: [{ targetType: 'resource', targetId: resource.id }],
      type: FOLLOWED_NEW_COMMENT,
      excludeUserIds,
    });
    if (!recipients.length) return;
    const project = await loadProject(projectId);
    await sendToFollowers({
      projectId,
      recipients,
      type: FOLLOWED_NEW_COMMENT,
      data: {
        resourceId: resource.id,
        redirectUrl: await resourceUrl(project, resource.id),
        comment: {
          description: comment.description,
          userName: comment.user?.displayName || '',
          createDateHumanized: comment.createDateHumanized,
          isReply: !!comment.parentId,
        },
      },
    });
  } catch (err) {
    console.error(
      `Failed to notify followers of a comment on resource ${resourceId}:`,
      err
    );
  }
}

/**
 * The statuses of a resource changed: mail its followers.
 */
async function notifyFollowersOfStatusChange({
  projectId,
  resourceId,
  previousStatuses = [],
  statuses = [],
  excludeUserIds = [],
}) {
  try {
    const resource = await loadResource(projectId, resourceId);
    if (!isVisibleToMembers(resource)) return;
    const recipients = await resolveFollowers({
      projectId,
      targets: [{ targetType: 'resource', targetId: resource.id }],
      type: FOLLOWED_STATUS_CHANGE,
      excludeUserIds,
    });
    if (!recipients.length) return;
    const project = await loadProject(projectId);
    const label = (status) => status.label || status.name;
    await sendToFollowers({
      projectId,
      recipients,
      type: FOLLOWED_STATUS_CHANGE,
      data: {
        resourceId: resource.id,
        redirectUrl: await resourceUrl(project, resource.id),
        previousStatuses: previousStatuses.map(label).join(', '),
        statuses: statuses.map(label).join(', '),
      },
    });
  } catch (err) {
    console.error(
      `Failed to notify followers of a status change on resource ${resourceId}:`,
      err
    );
  }
}

/** Status ids differ, ignoring order. */
function statusesChanged(previous, current) {
  const a = new Set((previous || []).map((s) => s.id));
  const b = new Set((current || []).map((s) => s.id));
  if (a.size !== b.size) return true;
  for (const id of a) if (!b.has(id)) return true;
  return false;
}

module.exports = {
  FOLLOWED_NEW_RESOURCE,
  FOLLOWED_NEW_COMMENT,
  FOLLOWED_STATUS_CHANGE,
  isVisibleToMembers,
  findFollowTarget,
  loadFollowTargets,
  resolveFollowers,
  notifyFollowersOfNewResource,
  notifyFollowersOfComment,
  notifyFollowersOfStatusChange,
  statusesChanged,
};
