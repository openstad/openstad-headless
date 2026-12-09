import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Op } from 'sequelize';
import { beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');
const {
  notifyFollowersOfNewResource,
  notifyFollowersOfComment,
  notifyFollowersOfStatusChange,
  statusesChanged,
} = require('./follows');

let follows = [];
let users = [];
let resource;
let sent = [];

db.Follow.findAll = async ({ where }) =>
  follows.filter(
    (f) =>
      f.projectId === where.projectId &&
      where[Op.or].some(
        (t) => t.targetType === f.targetType && t.targetId === f.targetId
      )
  );
db.User.unscoped = () => ({
  findAll: async ({ where }) =>
    users.filter(
      (u) => where.id.includes(u.id) && u.projectId === where.projectId
    ),
});
db.Resource.unscoped = () => ({ findOne: async () => resource });
db.Project.scope = () => ({
  findByPk: async () => ({ id: 1, url: 'wijk.example', emailConfig: {} }),
});
let mailsToday = 0;
let waiting = 0;
db.Notification.count = async ({ where }) =>
  where.status === 'digest' ? waiting : mailsToday;
db.Notification.create = async (data) => {
  sent.push(data);
  return data;
};

const user = (id, extra = {}) => ({
  id,
  projectId: 1,
  email: `u${id}@example.test`,
  emailNotificationConsent: true,
  notificationSettings: null,
  ...extra,
});

beforeEach(() => {
  sent = [];
  mailsToday = 0;
  waiting = 0;
  resource = {
    id: 10,
    projectId: 1,
    userId: 1,
    title: 'Bankje',
    publishDate: new Date(),
    isSpam: false,
    viewableByRole: 'all',
    tags: [{ id: 5 }],
  };
  users = [
    user(1),
    user(2),
    user(3),
    user(4, { emailNotificationConsent: false }),
    user(5, { notificationSettings: { groups: { following: false } } }),
    user(6, {
      notificationSettings: { items: { followedNewResource: false } },
    }),
  ];
});

const recipients = () => sent.map((n) => n.data.userId).sort();

describe('follower notifications', () => {
  it('a new resource goes to theme followers who want it, not to the author', async () => {
    follows = [
      { projectId: 1, userId: 1, targetType: 'tag', targetId: 5 },
      { projectId: 1, userId: 2, targetType: 'tag', targetId: 5 },
      { projectId: 1, userId: 3, targetType: 'tag', targetId: 5 },
      { projectId: 1, userId: 4, targetType: 'tag', targetId: 5 },
      { projectId: 1, userId: 5, targetType: 'tag', targetId: 5 },
      { projectId: 1, userId: 6, targetType: 'tag', targetId: 5 },
      { projectId: 1, userId: 7, targetType: 'tag', targetId: 99 },
    ];
    await notifyFollowersOfNewResource({ projectId: 1, resourceId: 10 });
    expect(recipients()).toEqual([2, 3]);
    expect(sent.every((n) => n.type === 'followed - new resource')).toBe(true);
    expect(sent[0].to).toBe('u2@example.test');
    expect(sent[0].data.resourceId).toBe(10);
    expect(sent[0].data.unsubscribeUrl).toContain('/user/unsubscribe/2/');
  });

  it('does nothing for an unpublished or hidden resource', async () => {
    follows = [{ projectId: 1, userId: 2, targetType: 'tag', targetId: 5 }];
    resource.publishDate = null;
    await notifyFollowersOfNewResource({ projectId: 1, resourceId: 10 });
    resource.publishDate = new Date();
    resource.viewableByRole = 'editor';
    await notifyFollowersOfNewResource({ projectId: 1, resourceId: 10 });
    expect(sent).toHaveLength(0);
  });

  it('a comment goes to resource followers except the excluded users', async () => {
    follows = [1, 2, 3, 5].map((userId) => ({
      projectId: 1,
      userId,
      targetType: 'resource',
      targetId: 10,
    }));
    await notifyFollowersOfComment({
      projectId: 1,
      resourceId: 10,
      comment: { description: 'Goed plan', user: { displayName: 'Kim' } },
      excludeUserIds: [3, 1],
    });
    expect(recipients()).toEqual([2]);
    expect(sent[0].type).toBe('followed - new comment');
    expect(sent[0].data.comment).toMatchObject({
      description: 'Goed plan',
      userName: 'Kim',
      isReply: false,
    });
  });

  it('a status change carries the old and new status labels', async () => {
    follows = [
      { projectId: 1, userId: 2, targetType: 'resource', targetId: 10 },
    ];
    await notifyFollowersOfStatusChange({
      projectId: 1,
      resourceId: 10,
      previousStatuses: [{ id: 1, name: 'open', label: 'Open' }],
      statuses: [{ id: 2, name: 'done', label: 'Uitgevoerd' }],
    });
    expect(sent).toHaveLength(1);
    expect(sent[0].type).toBe('followed - status change');
    expect(sent[0].data).toMatchObject({
      previousStatuses: 'Open',
      statuses: 'Uitgevoerd',
    });
  });

  it('compares statuses by id, ignoring order', () => {
    expect(
      statusesChanged([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 1 }])
    ).toBe(false);
    expect(statusesChanged([{ id: 1 }], [{ id: 2 }])).toBe(true);
    expect(statusesChanged([], [{ id: 2 }])).toBe(true);
  });

  describe('at most 5 direct follow mails per day', () => {
    beforeEach(() => {
      follows = [
        { projectId: 1, userId: 2, targetType: 'resource', targetId: 10 },
      ];
    });
    const comment = () =>
      notifyFollowersOfComment({
        projectId: 1,
        resourceId: 10,
        comment: { description: 'x' },
      });

    it('sends directly while fewer than 5 went out today', async () => {
      mailsToday = 4;
      await comment();
      expect(sent[0].status).toBeUndefined();
    });

    it('holds the 6th for the digest', async () => {
      mailsToday = 5;
      await comment();
      expect(sent[0].status).toBe('digest');
    });

    it('keeps holding while earlier mails are still waiting, even after midnight', async () => {
      mailsToday = 0;
      waiting = 2;
      await comment();
      expect(sent[0].status).toBe('digest');
    });
  });
});
