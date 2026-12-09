import express from 'express';
import crypto from 'node:crypto';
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
const captcha = require('../../lib/captcha');
const commentRouter = require('./comment');

let created = null;

db.Comment.create = async (data) => {
  created = data;
  return db.Comment.build({ id: 42, ...data });
};
let liked = 0;
const likeable = {
  id: 3,
  can: () => true,
  addUserVote: async () => {
    liked++;
    return false;
  },
};
db.Comment.scope = () => ({
  findByPk: async () => db.Comment.build({ id: 42, ...created }),
  findOne: async () => likeable,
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

const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
function solve(challenge) {
  for (let number = 0; number <= challenge.maxnumber; number++) {
    if (sha256(challenge.salt + number) === challenge.challenge) {
      const { algorithm, salt, signature } = challenge;
      return Buffer.from(
        JSON.stringify({
          algorithm,
          challenge: challenge.challenge,
          number,
          salt,
          signature,
        })
      ).toString('base64');
    }
  }
}

const url = '/project/1/resource/5/comment';
const body = { description: 'Een reactie van een mens' };
const anonymousUser = { role: 'anonymous', id: 12 };
const moderator = { role: 'moderator', id: 3 };
const member = { role: 'member', id: 7 };
const withCaptcha = { requiredUserRole: 'anonymous', captcha: true };

describe('POST comment with comments.captcha', () => {
  beforeEach(() => {
    created = null;
    captcha._reset();
  });

  it('works as before when the project has no captcha', async () => {
    const res = await request(
      createApp(anonymousUser, { requiredUserRole: 'anonymous' })
    )
      .post(url)
      .send(body);
    expect(res.status).toBe(200);
  });

  it('answers 428 with a challenge when the solution is missing', async () => {
    const res = await request(createApp(anonymousUser, withCaptcha))
      .post(url)
      .send(body);
    expect(res.status).toBe(428);
    expect(res.body.captcha.algorithm).toBe('SHA-256');
    expect(res.body.captcha.signature).toBeTruthy();
    expect(created).toBeNull();
  });

  it('creates the comment with a solved challenge, and only once', async () => {
    const app = createApp(anonymousUser, withCaptcha);
    const first = await request(app).post(url).send(body);
    const altcha = solve(first.body.captcha);

    const res = await request(app)
      .post(url)
      .send({ ...body, altcha });
    expect(res.status).toBe(200);
    expect(created.description).toBe(body.description);
    expect(created.altcha).toBeUndefined();

    created = null;
    const again = await request(app)
      .post(url)
      .send({ ...body, altcha });
    expect(again.status).toBe(400);
    expect(created).toBeNull();
  });

  it('refuses a wrong solution', async () => {
    const res = await request(createApp(anonymousUser, withCaptcha))
      .post(url)
      .send({ ...body, altcha: 'bm9wZQ==' });
    expect(res.status).toBe(400);
    expect(created).toBeNull();
  });

  it('lets moderators post without the check', async () => {
    const res = await request(createApp(moderator, withCaptcha))
      .post(url)
      .send(body);
    expect(res.status).toBe(200);
  });
});

describe('POST comment like with comments.captcha', () => {
  const likeUrl = '/project/1/resource/5/comment/3/vote/yes';

  beforeEach(() => {
    liked = 0;
    captcha._reset();
  });

  it('asks an anonymous account for the spam check', async () => {
    const res = await request(createApp(anonymousUser, withCaptcha))
      .post(likeUrl)
      .send({});
    expect(res.status).toBe(428);
    expect(res.body.captcha.signature).toBeTruthy();
    expect(liked).toBe(0);
  });

  it('places the like with a solved challenge', async () => {
    const app = createApp(anonymousUser, withCaptcha);
    const first = await request(app).post(likeUrl).send({});
    const res = await request(app)
      .post(likeUrl)
      .send({ altcha: solve(first.body.captcha) });
    expect(res.status).toBe(200);
    expect(liked).toBe(1);
  });

  it('lets logged-in members like without the check', async () => {
    const res = await request(createApp(member, withCaptcha))
      .post(likeUrl)
      .send({});
    expect(res.status).toBe(200);
    expect(liked).toBe(1);
  });

  it('asks nothing when the project has no spam check', async () => {
    const res = await request(
      createApp(anonymousUser, { likeRequiredUserRole: 'anonymous' })
    )
      .post(likeUrl)
      .send({});
    expect(res.status).toBe(200);
  });
});
