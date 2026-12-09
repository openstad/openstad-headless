// Bundles follow notifications that were held because the person already got
// their direct follow mails for today (see services/follows.js) into one
// 'followed - digest' mail, at most once per FOLLOW_DIGEST_INTERVAL_MS per
// person.
const { Op } = require('sequelize');
const UseLock = require('../lib/use-lock');

// Status only: skip the model's validate hooks, which expect a full row
// (bulk update builds an empty instance for them).
function setStatus(db, ids, status) {
  return db.Notification.update(
    { status },
    { where: { id: ids }, validate: false, hooks: false }
  );
}

function groupByRecipient(held) {
  const groups = new Map();
  for (const notification of held) {
    const key = `${notification.projectId}|${notification.to}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(notification);
  }
  return [...groups.values()];
}

// One entry per idea: new idea, comments, latest status change.
function digestItems(notifications, resourcesById, urlsById) {
  const byResource = new Map();
  for (const notification of notifications) {
    const data = notification.data || {};
    const resource = resourcesById.get(data.resourceId);
    if (!resource) continue;
    if (!byResource.has(resource.id)) {
      byResource.set(resource.id, {
        resource: { id: resource.id, title: resource.title },
        redirectUrl: urlsById.get(resource.id) || data.redirectUrl || '',
        isNew: false,
        comments: [],
        status: null,
      });
    }
    const item = byResource.get(resource.id);
    if (notification.type === 'followed - new resource') item.isNew = true;
    if (notification.type === 'followed - new comment' && data.comment) {
      item.comments.push(data.comment);
    }
    if (notification.type === 'followed - status change') {
      item.status = {
        previous: item.status?.previous ?? data.previousStatuses,
        current: data.statuses,
      };
    }
  }
  return [...byResource.values()];
}

async function sendDigest(db, follows, notifications, now) {
  const { projectId, to } = notifications[0];
  const userId = notifications[0].data?.userId;

  const lastSent = await db.Notification.max('updatedAt', {
    where: { projectId, to, type: follows.FOLLOWED_TYPES, status: 'sent' },
  });
  if (
    lastSent &&
    now - new Date(lastSent).getTime() < follows.FOLLOW_DIGEST_INTERVAL_MS
  ) {
    return 'waiting';
  }

  const ids = notifications.map((n) => n.id);
  const user = userId
    ? await db.User.unscoped().findOne({
        where: { id: userId, projectId },
        attributes: [
          'id',
          'email',
          'emailNotificationConsent',
          'notificationSettings',
        ],
      })
    : null;
  // choices may have changed since the notification was held
  const wanted = notifications.filter((n) =>
    follows.wantsNotification(user, n.type)
  );
  if (!wanted.length) {
    await setStatus(db, ids, 'cancelled');
    return 'cancelled';
  }

  const resourceIds = [
    ...new Set(wanted.map((n) => n.data?.resourceId).filter(Boolean)),
  ];
  const resources = await db.Resource.unscoped().findAll({
    where: { id: resourceIds, projectId },
    attributes: [
      'id',
      'title',
      'publishDate',
      'isSpam',
      'viewableByRole',
      'projectId',
    ],
  });
  const resourcesById = new Map(
    resources.filter((r) => follows.isVisibleToMembers(r)).map((r) => [r.id, r])
  );
  const project = await follows.loadProject(projectId);
  const urlsById = new Map();
  for (const id of resourcesById.keys()) {
    urlsById.set(id, await follows.resourceUrl(project, id));
  }
  const items = digestItems(wanted, resourcesById, urlsById);
  if (!items.length) {
    await setStatus(db, ids, 'cancelled');
    return 'cancelled';
  }

  try {
    const message = await db.NotificationMessage.create(
      {
        projectId,
        engine: 'email',
        type: follows.FOLLOWED_DIGEST,
        from: notifications[0].from,
        to,
      },
      {
        data: {
          userId,
          items,
          count: wanted.length,
          unsubscribeUrl: notifications[0].data?.unsubscribeUrl || '',
        },
      }
    );
    await message.send();
    await setStatus(db, ids, 'sent');
    return 'sent';
  } catch (err) {
    console.error(
      `[cron] send_follow_digests: digest to ${to} (project ${projectId}) failed:`,
      err
    );
    await setStatus(db, ids, 'failed');
    return 'failed';
  }
}

async function sendFollowDigests({
  db = require('../db'),
  now = Date.now(),
} = {}) {
  const follows = {
    ...require('../services/follows'),
    ...require('../services/notification-preferences'),
  };
  const held = await db.Notification.findAll({
    where: {
      status: follows.HELD_FOR_DIGEST,
      type: { [Op.in]: follows.FOLLOWED_TYPES },
    },
    order: [['id', 'ASC']],
  });
  const results = [];
  for (const group of groupByRecipient(held)) {
    try {
      results.push(await sendDigest(db, follows, group, now));
    } catch (err) {
      console.error('[cron] send_follow_digests error:', err);
      results.push('error');
    }
  }
  return results;
}

module.exports = {
  cronTime: '0 */10 * * * *',
  runOnInit: false,
  onTick: UseLock.createLockedExecutable({
    name: 'send-follow-digests',
    task: async (next) => {
      try {
        await sendFollowDigests();
        next();
      } catch (err) {
        next(err);
      }
    },
  }),
};

module.exports.sendFollowDigests = sendFollowDigests;
module.exports.digestItems = digestItems;
