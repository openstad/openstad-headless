import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const widgetOutput = require('./widget-output');
vi.spyOn(widgetOutput, 'getWidgetJavascriptOutput').mockImplementation(
  (settings, type, componentId, config) => `${componentId}\n${config}`
);
delete require.cache[require.resolve('./widget')];
const widgetRouter = require('./widget');
const widgetSettings = require('./widget-settings');

const widgetType = Object.keys(widgetSettings())[0];

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/widget', widgetRouter);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

describe('POST /widget/preview', () => {
  it('sanitises rawInput that is hoisted from config.general', async () => {
    const res = await request(createApp())
      .post('/widget/preview')
      .send({
        widgetType,
        general: { rawInput: '<img src=x onerror=alert(1)><p>ok</p>' },
      });

    expect(res.status).toBe(200);
    expect(res.text).not.toContain('onerror=alert');
  });

  it('sanitises a root rawInput stored before the write-side fix', async () => {
    const res = await request(createApp())
      .post('/widget/preview')
      .send({ widgetType, rawInput: '<img src=x onerror=alert(1)>' });

    expect(res.status).toBe(200);
    expect(res.text).not.toContain('onerror=alert');
  });

  it('does not put a markup-bearing widgetId into the component id', async () => {
    const res = await request(createApp())
      .post('/widget/preview')
      .send({ widgetType, widgetId: '12"><img src=x onerror=alert(1)>' });

    expect(res.status).toBe(200);
    expect(res.text).not.toContain('<img src=x');
    expect(res.text).not.toMatch(/osc-component-12"/);
  });
});
