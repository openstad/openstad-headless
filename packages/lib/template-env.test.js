import nunjucks from 'nunjucks';
import { afterEach, describe, expect, it } from 'vitest';

const { createTemplateEnv, toPlainData } = require('./template-env');

const CANARY = 'globalThis.__templateEnvCanary = true; return 1';

// Each template tries to reach `Function` (or call a context method) along a
// different route. Rendering may throw or produce empty output, but the
// payload must never run.
const escapeAttempts = [
  `{{ range.constructor("${CANARY}")() }}`,
  `{{ "".constructor.constructor("${CANARY}")() }}`,
  `{{ (1).constructor("${CANARY}")() }}`,
  `{{ [1]["constr" + "uctor"]["constr" + "uctor"]("${CANARY}")() }}`,
  `{{ constructor.getOwnPropertyDescriptor(constructor.getPrototypeOf(toString), "constructor").value("${CANARY}")() }}`,
  `{{ __lookupGetter__("__proto__")().constructor("${CANARY}")() }}`,
  `{{ valueOf().env.filters.safe.constructor("${CANARY}")() }}`,
  `{{ user.sequelize.query("select 1") }}`,
  `{{ user.destroy() }}`,
  `{% include "../../package.json" %}`,
  `{% import "../../package.json" as pkg %}`,
  `{% extends "../../package.json" %}`,
  // Bare-name routes: Object.prototype members and a rewired prototype chain.
  `{% set __proto__ = constructor %}{{ constructor("${CANARY}")() }}`,
  `{% set __proto__ = constructor %}{% set fn = constructor %}{{ fn("${CANARY}")() }}`,
  `{{ constructor("${CANARY}")() }}`,
  `{{ valueOf().env.filters.safe("${CANARY}") }}`,
  `{% set obj = valueOf() %}{{ obj.env.filters.safe.constructor("${CANARY}")() }}`,
  // Loop variables bypass member lookup; iterables must not yield functions.
  `{% for k, v in valueOf().env.filters %}{% set __proto__ = v %}{{ constructor("${CANARY}")() }}{% endfor %}`,
  `{% for k, v in user %}{{ v("${CANARY}") }}{% endfor %}`,
  `{% for v in list %}{{ v("${CANARY}") }}{% endfor %}`,
];

function attemptRender(env, template, data) {
  try {
    return env.renderString(template, data);
  } catch (err) {
    return err;
  }
}

describe('createTemplateEnv', () => {
  afterEach(() => {
    delete globalThis.__templateEnvCanary;
  });

  it.each(escapeAttempts)('does not execute %s', (template) => {
    const env = createTemplateEnv();
    const user = {
      sequelize: { query: () => (globalThis.__templateEnvCanary = true) },
      destroy: () => (globalThis.__templateEnvCanary = true),
    };
    const list = [() => (globalThis.__templateEnvCanary = true)];
    attemptRender(env, template, { user, list });
    expect(globalThis.__templateEnvCanary).toBeUndefined();
  });

  it('never returns a function from a member lookup', () => {
    const env = createTemplateEnv();
    expect(
      env.renderString('{{ user.destroy }}', { user: { destroy() {} } })
    ).toBe('');
    expect(env.renderString('{{ title.toUpperCase }}', { title: 'x' })).toBe(
      ''
    );
  });

  it('still renders ordinary template syntax', () => {
    const env = createTemplateEnv();
    const out = env.renderString(
      '{% set a = "x" %}{% if a %}{{ a | upper }}{% endif %}' +
        '{% for i in list %}{{ i }}{% endfor %} ' +
        '{{ project.config.resources.title }} {{ list.length }} ' +
        '{{ logo or ((imagePath or "") + "/logo.png") }}',
      {
        list: [1, 2],
        project: { config: { resources: { title: 'T' } } },
        imagePath: '/img',
      }
    );
    expect(out).toBe('X12 T 2 /img/logo.png');
  });

  it('still iterates plain objects and keeps set variables', () => {
    const env = createTemplateEnv();
    const out = env.renderString(
      '{% set greeting = "Hi" %}{% for k, v in tags %}{{ greeting }} {{ k }}={{ v }};{% endfor %}' +
        '{% for item in items %}{{ item.name }}{% endfor %}',
      { tags: { a: 1, b: 'x' }, items: [{ name: 'n1' }, { name: 'n2' }] }
    );
    expect(out).toBe('Hi a=1;Hi b=x;n1n2');
  });

  it('leaves other environments in the process untouched', () => {
    const plain = new nunjucks.Environment([]);
    expect(plain.renderString('{{ s.toUpperCase() }}', { s: 'ok' })).toBe('OK');
  });

  it('restores normal lookups after a render that throws', () => {
    const env = createTemplateEnv();
    attemptRender(env, '{{ user.destroy() }}', { user: { destroy() {} } });
    const plain = new nunjucks.Environment([]);
    expect(plain.renderString('{{ s.toUpperCase() }}', { s: 'ok' })).toBe('OK');
  });
});

describe('toPlainData', () => {
  it('strips Sequelize instances down to their attributes', () => {
    const instance = {
      sequelize: {},
      get: ({ plain }) => (plain ? { id: 1, title: 'T' } : null),
      destroy: () => {},
    };
    const plain = toPlainData({
      resource: instance,
      resources: [instance],
      redirectUrl: 'https://example.org',
      nested: { keep: true },
    });
    expect(plain).toEqual({
      resource: { id: 1, title: 'T' },
      resources: [{ id: 1, title: 'T' }],
      redirectUrl: 'https://example.org',
      nested: { keep: true },
    });
    expect(plain.resource.destroy).toBeUndefined();
    expect(plain.resource.sequelize).toBeUndefined();
  });

  it('recursively strips nested Sequelize instances', () => {
    const nested = {
      sequelize: {},
      get: ({ plain }) => (plain ? { id: 2 } : null),
      save: () => {},
    };
    const plain = toPlainData({
      wrapper: { inner: nested, label: 'x' },
    });
    expect(plain.wrapper.inner).toEqual({ id: 2 });
    expect(plain.wrapper.label).toBe('x');
  });

  it('drops _previousDataValues and sequelize keys from plain objects', () => {
    const plain = toPlainData({
      obj: { name: 'A', _previousDataValues: { name: 'old' }, sequelize: {} },
    });
    expect(plain.obj).toEqual({ name: 'A' });
  });

  it('passes Buffer and Date through without iterating', () => {
    const buf = Buffer.from('hello');
    const date = new Date('2026-01-01');
    const plain = toPlainData({
      attachment: { content: buf, name: 'file.pdf' },
      created: date,
    });
    expect(Buffer.isBuffer(plain.attachment.content)).toBe(true);
    expect(plain.attachment.content).toBe(buf);
    expect(plain.created).toBe(date);
  });

  it('handles circular references without infinite loop', () => {
    const circular = { name: 'loop' };
    circular.self = circular;
    const plain = toPlainData({ item: circular });
    expect(plain.item.name).toBe('loop');
    expect(plain.item.self).toBeUndefined();
  });
});

describe('render work limit', () => {
  const { createTemplateEnv } = require('./template-env');

  it('nested loops over literals are stopped', () => {
    const env = createTemplateEnv();
    const t =
      '{% for a in [1,2,3,4,5,6,7,8,9,10] %}'.repeat(12) +
      'x' +
      '{% endfor %}'.repeat(12);
    const start = Date.now();
    expect(() => env.renderString(t, {})).toThrow(/limit exceeded/);
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it('a normal loop still renders', () => {
    const env = createTemplateEnv();
    expect(
      env.renderString('{% for i in items %}{{ i }}{% endfor %}', {
        items: [1, 2, 3],
      })
    ).toBe('123');
  });
});

describe('string and output limits', () => {
  const { createTemplateEnv } = require('./template-env');

  it('charges strings by length when looping', () => {
    const env = createTemplateEnv();
    expect(() =>
      env.renderString('{% for c in s %}{% endfor %}', { s: 'x'.repeat(60000) })
    ).toThrow(/limit exceeded/);
  });

  it('rejects amplifying filters', () => {
    const env = createTemplateEnv();
    expect(() => env.renderString('{{ "a" | center(100000000) }}', {})).toThrow(
      /too large/
    );
    expect(() =>
      env.renderString('{{ s | replace("x", "yyyyyyyyyyyyyyyyyyyy") }}', {
        s: 'x'.repeat(100000),
      })
    ).toThrow(/too large/);
  });

  it('caps total output length', () => {
    const env = createTemplateEnv();
    expect(() =>
      env.renderString('{{ s }}{{ s }}', { s: 'x'.repeat(600000) })
    ).toThrow(/Template output too large/);
  });
});
