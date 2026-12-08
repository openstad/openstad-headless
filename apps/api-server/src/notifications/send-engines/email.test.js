import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const nodemailer = require('nodemailer');
const AzureTransport = require('@openstad-headless/lib/azure-transport');
const db = require('../../db');
const sendEngines = require('./index');
const sendEmail = require('./email');

const message = {
  from: 'noreply@example.com',
  to: 'user@example.com',
  subject: 'Onderwerp',
  body: '<p>Hallo</p>',
};

function captureSentMail() {
  const sendMail = vi.fn(async () => ({}));
  vi.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail });
  return sendMail;
}

describe('email send engine', () => {
  afterEach(() => vi.restoreAllMocks());

  it('adds a Reply-To when one is given', async () => {
    const sendMail = captureSentMail();

    await sendEmail({ message, replyTo: 'reply@example.com' });

    expect(sendMail.mock.calls[0][0].replyTo).toBe('reply@example.com');
  });

  it('leaves Reply-To out when none is given', async () => {
    const sendMail = captureSentMail();

    await sendEmail({ message });

    expect(sendMail.mock.calls[0][0]).not.toHaveProperty('replyTo');
  });
});

describe('email send engine on Microsoft Graph', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function graphMessageFor(args) {
    vi.stubEnv('MAIL_TRANSPORTER_TYPE', 'ms-graph');
    vi.stubEnv('MAIL_MICROSOFT_GRAPH_CLIENT_ID', 'client');
    vi.stubEnv('MAIL_MICROSOFT_GRAPH_CLIENT_SECRET', 'secret');
    vi.stubEnv('MAIL_MICROSOFT_GRAPH_TENANT_ID', 'tenant');
    vi.spyOn(AzureTransport.prototype, 'getAccessToken').mockResolvedValue(
      'token'
    );
    const fetchMock = vi.fn(async () => ({ ok: true, text: async () => '' }));
    vi.stubGlobal('fetch', fetchMock);

    await sendEmail(args);

    return JSON.parse(fetchMock.mock.calls[0][1].body).message;
  }

  it('adds the Reply-To to the Graph message', async () => {
    const graphMessage = await graphMessageFor({
      message,
      replyTo: 'Team <reply@example.com>',
    });

    expect(graphMessage.replyTo).toEqual([
      { emailAddress: { address: 'reply@example.com' } },
    ]);
  });

  it('leaves Reply-To out of the Graph message when none is given', async () => {
    const graphMessage = await graphMessageFor({ message });

    expect(graphMessage).not.toHaveProperty('replyTo');
  });
});

describe('NotificationMessage.send', () => {
  afterEach(() => vi.restoreAllMocks());

  function storedMessage(projectId) {
    const notificationMessage = db.NotificationMessage.build(
      { id: 1, projectId, engine: 'email', type: 'action', ...message },
      { isNewRecord: false }
    );
    notificationMessage.update = vi.fn(async () => notificationMessage);
    return notificationMessage;
  }

  function projectWithReplyTo(replyTo) {
    const findByPk = vi.fn(async () => ({
      emailConfig: { notifications: { replyTo } },
    }));
    vi.spyOn(db.Project, 'scope').mockReturnValue({ findByPk });
    return findByPk;
  }

  it("passes the project's reply-to address to the send engine", async () => {
    const findByPk = projectWithReplyTo('reply@example.com');
    const engine = vi.spyOn(sendEngines, 'email').mockResolvedValue();

    await storedMessage(7).send();

    expect(findByPk).toHaveBeenCalledWith(7);
    expect(engine.mock.calls[0][0].replyTo).toBe('reply@example.com');
  });

  it('passes no reply-to when the project has none', async () => {
    projectWithReplyTo('');
    const engine = vi.spyOn(sendEngines, 'email').mockResolvedValue();

    await storedMessage(7).send();

    expect(engine.mock.calls[0][0].replyTo).toBeUndefined();
  });
});
