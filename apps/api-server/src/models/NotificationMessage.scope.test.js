import { describe, expect, it } from 'vitest';

import notificationMessageModel from './NotificationMessage.js';

const template = {
  subject: 'Hi',
  body: '<mjml><mj-body><mj-section><mj-column><mj-text>[S={{ project.config.auth.provider.openstad.clientSecret }};U={{ user.id }};US={{ users | length }};R={{ resource.id }};C={{ comment.id }};P={{ project.title }}]</mj-text></mj-column></mj-section></mj-body></mjml>',
};

const row = (id, projectId, extra = {}) => ({ id, projectId, ...extra });

const rows = {
  users: { 5: row(5, 1), 6: row(6, 2) },
  resources: { 7: row(7, 1), 8: row(8, 2) },
  comments: {
    9: row(9, undefined, { resourceId: 7 }),
    10: row(10, undefined, { resourceId: 8 }),
  },
};

function buildRender() {
  let hooks;
  const db = {
    NotificationTemplate: { findOne: async () => template },
    Project: {
      scope: () => ({
        findByPk: async () => ({
          sequelize: {},
          get: () => ({
            id: 1,
            title: 'Mine',
            config: {
              auth: { provider: { openstad: { clientSecret: 'TOPSECRET' } } },
            },
          }),
        }),
      }),
    },
    User: {
      findByPk: async (id) => rows.users[id] || null,
      findAll: async ({ where }) => where.id.map((id) => rows.users[id]),
    },
    Resource: { findByPk: async (id) => rows.resources[id] || null },
    Comment: { findByPk: async (id) => rows.comments[id] || null },
  };
  const sequelize = {
    define: (name, attributes, options) => {
      hooks = options.hooks;
      return { prototype: {} };
    },
  };
  const types = { INTEGER: 1, ENUM: () => 1, STRING: 1, TEXT: 1 };
  notificationMessageModel(db, sequelize, types);

  return async (data) => {
    const instance = { projectId: 1, type: 'custom', engine: 'email' };
    await hooks.beforeValidate(instance, { data });
    return instance.body;
  };
}

describe('NotificationMessage template data', () => {
  it('renders rows of the notification project', async () => {
    const body = await buildRender()({
      userId: 5,
      resourceId: 7,
      commentId: 9,
    });

    expect(body).toContain('U=5;');
    expect(body).toContain('R=7;C=9;P=Mine]');
  });

  it('does not expose rows of other projects', async () => {
    const body = await buildRender()({
      userId: 6,
      resourceId: 8,
      commentId: 10,
    });

    expect(body).toContain('U=;US=0;R=;C=;P=Mine]');
  });

  it('drops other projects users from an id list', async () => {
    const body = await buildRender()({ userId: [5, 6] });

    expect(body).toContain('US=1;');
  });

  it('never renders the auth client secret', async () => {
    const body = await buildRender()({});

    expect(body).not.toContain('TOPSECRET');
  });
});
