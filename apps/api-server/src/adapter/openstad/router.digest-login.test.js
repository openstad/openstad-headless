import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const router = require('./router');

function createApp() {
  const app = express();
  app.use((req, res, next) => {
    req.project = { id: 1, url: 'https://example.com', config: {} };
    req.authConfig = {};
    next();
  });
  app.use(router);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

describe('digest-login returnTo handling', () => {
  it.each(['%25', '%E0%A4%A'])(
    'responds 400 for malformed returnTo %s',
    async (returnTo) => {
      const res = await request(createApp()).get(
        `/project/1/digest-login?returnTo=${returnTo}`
      );
      expect(res.status).toBe(400);
    }
  );

  it('responds 403 for an allowed returnTo without code', async () => {
    const res = await request(createApp()).get(
      `/project/1/digest-login?returnTo=${encodeURIComponent('https://example.com/')}`
    );
    expect(res.status).toBe(403);
  });
});
