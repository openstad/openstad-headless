import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const getExtraDataConfig = require('./getExtraDataConfig');

const setter = getExtraDataConfig({}, 'resources').set;

function run(oldValue, value) {
  const self = {
    stored: oldValue,
    getDataValue() {
      return this.stored;
    },
    setDataValue(_k, v) {
      this.stored = v;
    },
  };
  setter.call(self, value);
  return self.stored;
}

describe('extraData setter prototype pollution', () => {
  afterEach(() => {
    delete Object.prototype.polluted;
  });

  it('does not write onto Object.prototype via a stored __proto__ key', () => {
    const old = JSON.parse('{"b":{"__proto__":{"polluted":"x"}}}');
    const incoming = JSON.parse('{"b":{}}');
    run(old, incoming);
    expect({}.polluted).toBeUndefined();
  });

  it('does not store an incoming nested __proto__ key', () => {
    const out = run({}, JSON.parse('{"b":{"__proto__":{"polluted":"x"}}}'));
    expect(Object.prototype.hasOwnProperty.call(out.b, '__proto__')).toBe(
      false
    );
  });

  it('keeps normal merge behaviour', () => {
    const out = run({ a: 'old', b: 'keep' }, { a: 'new' });
    expect(out).toEqual({ a: 'new', b: 'keep' });
  });
});
