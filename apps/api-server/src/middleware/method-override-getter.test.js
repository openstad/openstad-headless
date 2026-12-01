import bodyParser from 'body-parser';
import express from 'express';
import methodOverride from 'method-override';
import { createRequire } from 'node:module';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const methodOverrideGetter = require('./method-override-getter');

function app() {
  const server = express();
  server.use(bodyParser.urlencoded({ extended: true }));
  server.use(methodOverride(methodOverrideGetter));
  server.post('/x', (req, res) => res.send('POST'));
  server.delete('/x', (req, res) => res.send('DELETE'));
  return server;
}

describe('method-override-getter', () => {
  it('ignores _method in a form body', async () => {
    const res = await request(app())
      .post('/x')
      .type('form')
      .send({ _method: 'DELETE' });
    expect(res.text).toBe('POST');
  });

  it('still honors the override header', async () => {
    const res = await request(app())
      .post('/x')
      .set('X-HTTP-Method-Override', 'DELETE');
    expect(res.text).toBe('DELETE');
  });
});
