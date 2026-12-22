import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../../db');
const submissionRouter = require('./submission');

const notificationCreate = vi.fn(async () => ({}));
let widget;

db.Notification.create = notificationCreate;
db.Submission.create = async (data) => ({
  id: 11,
  ...data,
  toJSON: () => ({ id: 11 }),
});
db.Widget.findOne = vi.fn(async ({ where }) =>
  widget && widget.id == where.id && widget.projectId == where.projectId
    ? widget
    : null
);

function createApp() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { role: 'anonymous', id: null };
    req.project = { id: 1, config: {} };
    next();
  });
  app.use('/project/:projectId(\\d+)/submission', submissionRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const submit = (widgetId) =>
  request(createApp())
    .post('/project/1/submission')
    .send({
      widgetId,
      submittedData: {
        answer: 'x',
        confirmationAdmin: true,
        overwriteEmailAddress: 'victim@example.com',
      },
    });

const adminMail = async () => {
  await vi.waitFor(() => expect(notificationCreate).toHaveBeenCalled());
  return notificationCreate.mock.calls.find(
    ([n]) => n.type === 'new enquete - admin'
  )[0];
};

describe('POST submission admin confirmation recipients', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    widget = {
      id: 4,
      projectId: 1,
      config: { confirmation: { overwriteEmailAddress: 'beheer@example.nl' } },
    };
  });

  it('uses the recipients from the widget config, not from the request', async () => {
    await submit(4);

    expect((await adminMail()).data.emailReceivers).toEqual([
      'beheer@example.nl',
    ]);
  });

  it('falls back to the project default without a widget', async () => {
    await submit(undefined);

    expect((await adminMail()).data.emailReceivers).toBeUndefined();
  });

  describe('user confirmation', () => {
    const submitUser = (submittedData) =>
      request(createApp())
        .post('/project/1/submission')
        .send({
          widgetId: 4,
          submittedData: { confirmationUser: true, ...submittedData },
        });
    const userMails = () =>
      notificationCreate.mock.calls.filter(
        ([n]) => n.type === 'new enquete - user'
      );

    beforeEach(() => {
      widget.config.confirmation = {
        confirmationUser: true,
        userEmailAddress: 'email',
      };
    });

    it('sends nothing when the widget has the confirmation disabled', async () => {
      widget.config.confirmation.confirmationUser = false;
      await submitUser({
        email: 'a@example.com',
        userEmailAddress: 'a@example.com',
      });
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(userMails()).toHaveLength(0);
    });

    it('sends to the address in the configured field only', async () => {
      await submitUser({ email: 'a@example.com', userEmailAddress: 'x@y.nl' });
      await vi.waitFor(() => expect(userMails()).toHaveLength(1));

      expect(userMails()[0][0].to).toBe('a@example.com');
    });

    it('rejects a comma-separated address list', async () => {
      await submitUser({
        email: 'a@example.com,b@example.com',
        userEmailAddress: 'a@example.com,b@example.com',
      });
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(userMails()).toHaveLength(0);
    });

    it('rejects an address with an empty domain label', async () => {
      await submitUser({ email: 'a@b..c' });
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(userMails()).toHaveLength(0);
    });

    it('checks a very long crafted address quickly', async () => {
      const crafted = '!@!.' + '!.'.repeat(40000) + ' x';
      const started = Date.now();
      await submitUser({ email: crafted });
      const elapsed = Date.now() - started;
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(elapsed).toBeLessThan(1000);
      expect(userMails()).toHaveLength(0);
    });
  });

  it('keeps running when the admin notification cannot be stored', async () => {
    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    let attempted = false;
    db.Notification.create = () => {
      attempted = true;
      return Promise.reject(
        new Error("Data too long for column 'to' at row 1")
      );
    };

    try {
      const res = await submit(4);
      await vi.waitFor(() => expect(attempted).toBe(true));
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(res.status).toBe(200);
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
      db.Notification.create = notificationCreate;
    }
  });
});
