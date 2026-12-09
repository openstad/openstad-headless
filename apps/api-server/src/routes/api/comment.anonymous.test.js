import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../../db');
const commentRouter = require('./comment');

let created = null;

db.Comment.create = async (data) => {
  created = data;
  return db.Comment.build({ id: 42, ...data });
};
db.Comment.scope = () => ({
  findByPk: async () => db.Comment.build({ id: 42, ...created }),
});
db.Resource.scope = () => ({
  findByPk: async () => ({ projectId: 1, auth: { canComment: () => true } }),
});
db.Project.unscoped = () => ({
  findByPk: async () => null,
});

function createApp(user, comments) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = user;
    req.project = { id: 1, config: { comments } };
    next();
  });
  app.use(
    '/project/:projectId(\\d+)/resource/:resourceId(\\d+)/comment',
    commentRouter
  );
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

const url = '/project/1/resource/5/comment';
const body = { description: 'Een reactie zonder in te loggen' };
const visitor = { role: 'anonymous', id: null };
const anonymousUser = { role: 'anonymous', id: 12 };
const member = { role: 'member', id: 7 };
const openToAll = { requiredUserRole: 'anonymous' };
const likesOpen = { likeRequiredUserRole: 'anonymous' };
const bothOpen = { ...openToAll, ...likesOpen };

describe('POST comment with comments.requiredUserRole', () => {
  beforeEach(() => {
    created = null;
  });

  it('refuses an anonymous account when the project requires a login', async () => {
    const res = await request(createApp(anonymousUser, {}))
      .post(url)
      .send(body);
    expect(res.status).toBe(403);
    expect(created).toBeNull();
  });

  it('accepts an anonymous account when the project allows it', async () => {
    const res = await request(createApp(anonymousUser, openToAll))
      .post(url)
      .send(body);
    expect(res.status).toBe(200);
    expect(created.userId).toBe(12);
    expect(created.description).toBe(body.description);
  });

  it('still needs an account: a visitor without one gets 401', async () => {
    const res = await request(createApp(visitor, openToAll))
      .post(url)
      .send(body);
    expect(res.status).toBe(401);
    expect(created).toBeNull();
  });

  it('keeps accepting members when anonymous comments are allowed', async () => {
    const res = await request(createApp(member, openToAll))
      .post(url)
      .send(body);
    expect(res.status).toBe(200);
    expect(created.userId).toBe(7);
  });
});

describe('Comment reply and vote rights follow their own settings', () => {
  function commentIn(comments) {
    const comment = db.Comment.build({
      id: 3,
      resourceId: 5,
      userId: 7,
      description: 'Bestaande reactie',
    });
    comment.resource = {
      project: { config: { comments } },
      auth: { canComment: () => true },
    };
    return comment;
  }

  it('lets an anonymous account reply only when commenting is open', () => {
    expect(commentIn({}).can('reply', anonymousUser)).toBeFalsy();
    expect(commentIn(openToAll).can('reply', anonymousUser)).toBeTruthy();
    expect(commentIn(likesOpen).can('reply', anonymousUser)).toBeFalsy();
  });

  it('lets an anonymous account like only when liking is open, apart from commenting', () => {
    expect(commentIn({}).can('vote', anonymousUser)).toBeFalsy();
    expect(commentIn(openToAll).can('vote', anonymousUser)).toBeFalsy();
    expect(commentIn(likesOpen).can('vote', anonymousUser)).toBeTruthy();
    expect(commentIn(bothOpen).can('vote', anonymousUser)).toBeTruthy();
  });

  it('keeps letting members like, whatever the settings', () => {
    expect(commentIn({}).can('vote', member)).toBeTruthy();
    expect(commentIn(likesOpen).can('vote', member)).toBeTruthy();
  });

  it('never lets a visitor without an account reply or like', () => {
    expect(commentIn(bothOpen).can('reply', visitor)).toBeFalsy();
    expect(commentIn(bothOpen).can('vote', visitor)).toBeFalsy();
  });

  it('gives an anonymous author no edit or delete rights on other comments', () => {
    const json = commentIn(openToAll).toJSON(anonymousUser);
    expect(json.can.edit).toBeUndefined();
    expect(json.can.delete).toBeUndefined();
  });
});
