import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const securityHeaders = require('./security-headers');

const project = {
  id: 1,
  url: 'https://participatie.example.nl',
  config: { allowedDomains: ['participatie.example.nl'] },
};

function app(reqProject) {
  const server = express();
  server.use((req, res, next) => {
    req.project = reqProject;
    next();
  });
  server.use(securityHeaders);
  server.all('*', (req, res) => res.json({}));
  return server;
}

describe('security-headers CORS', () => {
  it('never allows credentials', async () => {
    const res = await request(app(project))
      .get('/api/project/1/resource')
      .set('Origin', 'https://participatie.example.nl');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('answers an unknown origin on a public path with a wildcard instead of reflecting it', async () => {
    const res = await request(app())
      .get('/')
      .set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });

  it('never reflects the null origin', async () => {
    const onProjectPath = await request(app(project))
      .get('/api/project/1/resource')
      .set('Origin', 'null');
    expect(onProjectPath.headers['access-control-allow-origin']).not.toBe(
      'null'
    );

    const onPublicPath = await request(app()).get('/').set('Origin', 'null');
    expect(onPublicPath.headers['access-control-allow-origin']).not.toBe(
      'null'
    );
  });

  it('reflects an allowed origin on a project path and varies on Origin', async () => {
    const res = await request(app(project))
      .get('/api/project/1/resource')
      .set('Origin', 'https://participatie.example.nl');
    expect(res.headers['access-control-allow-origin']).toBe(
      'https://participatie.example.nl'
    );
    expect(res.headers.vary).toMatch(/Origin/);
  });

  it('does not reflect an unknown origin on a project path', async () => {
    const res = await request(app(project))
      .get('/api/project/1/resource')
      .set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).not.toBe(
      'https://evil.example'
    );
    expect(res.headers['access-control-allow-origin']).not.toBe('*');
  });
});
