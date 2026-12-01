import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');

const payload = '<img src="x" onerror="alert(1)">';

const saveHook = async (widget) => {
  await db.Widget.runHooks('beforeSave', widget, {});
  return widget.config;
};

describe('Widget rawInput sanitization', () => {
  it.each(['resourcewithmap', 'multiprojectresourceoverview', 'rawresource'])(
    'strips event handlers from rawInput for type %s',
    async (type) => {
      const widget = db.Widget.build({
        type,
        description: 'x',
        config: { rawInput: payload, other: 1 },
      });
      const config = await saveHook(widget);
      expect(config.rawInput).not.toMatch(/onerror/i);
      expect(config.other).toBe(1);
    }
  );

  it('leaves configs without rawInput untouched', async () => {
    const widget = db.Widget.build({
      type: 'map',
      description: 'x',
      config: { foo: 'bar' },
    });
    expect(await saveHook(widget)).toEqual({ foo: 'bar' });
  });
});
