import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');
const { sendFollowDigests, digestItems } = require('./send_follow_digests');

const HOUR = 60 * 60 * 1000;
const NOW = new Date('2026-12-02T15:00:00Z').getTime();

let held;
let lastSent;
let user;
let statusUpdates;
let messages;

const notification = (id, to, type, data) => ({
  id,
  projectId: 1,
  to,
  from: 'noreply@example.test',
  type,
  status: 'digest',
  data: { userId: to === 'a@example.test' ? 2 : 3, resourceId: 10, ...data },
});

db.Notification.findAll = async () => held;
db.Notification.max = async (field, { where }) => lastSent[where.to] ?? null;
db.Notification.update = async (values, options) => {
  // a bulk update must not run the row hooks (they need a full notification)
  expect(options).toMatchObject({ validate: false, hooks: false });
  statusUpdates.push([values.status, options.where.id]);
};
db.User.unscoped = () => ({ findOne: async ({ where }) => user(where.id) });
db.Resource.unscoped = () => ({
  findAll: async () => [
    {
      id: 10,
      projectId: 1,
      title: 'Bankjes',
      publishDate: new Date(),
      isSpam: false,
      viewableByRole: 'all',
    },
  ],
});
db.Project.scope = () => ({
  findByPk: async () => ({ id: 1, url: 'wijk.example', emailConfig: {} }),
});
db.NotificationMessage.create = vi.fn(async (values, { data }) => {
  const message = { values, data, send: vi.fn(async () => {}) };
  messages.push(message);
  return message;
});

beforeEach(() => {
  statusUpdates = [];
  messages = [];
  lastSent = {};
  user = (id) => ({
    id,
    email: 'x@example.test',
    emailNotificationConsent: true,
    notificationSettings: null,
  });
  held = [
    notification(1, 'a@example.test', 'followed - new comment', {
      comment: { description: 'Eens', userName: 'Kim' },
    }),
    notification(2, 'a@example.test', 'followed - status change', {
      previousStatuses: 'Open',
      statuses: 'Uitgevoerd',
    }),
    notification(3, 'b@example.test', 'followed - new comment', {
      comment: { description: 'Mooi' },
    }),
  ];
});

describe('send_follow_digests', () => {
  it('sends one digest per person and marks the held notifications sent', async () => {
    const results = await sendFollowDigests({ db, now: NOW });

    expect(results).toEqual(['sent', 'sent']);
    expect(messages.map((m) => m.values.to)).toEqual([
      'a@example.test',
      'b@example.test',
    ]);
    expect(messages[0].values.type).toBe('followed - digest');
    expect(messages[0].data.count).toBe(2);
    expect(messages[0].data.items).toHaveLength(1);
    expect(messages[0].data.items[0]).toMatchObject({
      resource: { id: 10, title: 'Bankjes' },
      comments: [{ description: 'Eens', userName: 'Kim' }],
      status: { previous: 'Open', current: 'Uitgevoerd' },
    });
    expect(statusUpdates).toEqual([
      ['sent', [1, 2]],
      ['sent', [3]],
    ]);
  });

  it('waits until 2 hours after the last follow mail to that person', async () => {
    lastSent['a@example.test'] = new Date(NOW - 1.5 * HOUR);
    lastSent['b@example.test'] = new Date(NOW - 2.5 * HOUR);

    const results = await sendFollowDigests({ db, now: NOW });

    expect(results).toEqual(['waiting', 'sent']);
    expect(messages.map((m) => m.values.to)).toEqual(['b@example.test']);
  });

  it('drops what the person switched off in the meantime', async () => {
    user = (id) => ({
      id,
      email: 'x@example.test',
      emailNotificationConsent: true,
      notificationSettings: { items: { followedNewComment: false } },
    });

    await sendFollowDigests({ db, now: NOW });

    // a: only the status change is left; b: nothing left
    expect(messages).toHaveLength(1);
    expect(messages[0].data.count).toBe(1);
    expect(statusUpdates).toContainEqual(['cancelled', [3]]);
  });

  it('marks the held notifications failed when sending fails', async () => {
    held = held.slice(2);
    db.NotificationMessage.create.mockImplementationOnce(async () => ({
      send: async () => {
        throw new Error('smtp down');
      },
    }));
    const results = await sendFollowDigests({ db, now: NOW });
    expect(results).toEqual(['failed']);
    expect(statusUpdates).toEqual([['failed', [3]]]);
  });

  it('keeps the earliest previous status when a status changes twice', () => {
    const items = digestItems(
      [
        notification(1, 'a', 'followed - status change', {
          previousStatuses: 'Open',
          statuses: 'In behandeling',
        }),
        notification(2, 'a', 'followed - status change', {
          previousStatuses: 'In behandeling',
          statuses: 'Uitgevoerd',
        }),
      ],
      new Map([[10, { id: 10, title: 'Bankjes' }]]),
      new Map()
    );
    expect(items[0].status).toEqual({
      previous: 'Open',
      current: 'Uitgevoerd',
    });
  });
});
