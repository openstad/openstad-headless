import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const captcha = require('./captcha');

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
  throw new Error('unsolvable');
}

const decode = (payload) =>
  JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64');

describe('captcha', () => {
  beforeEach(() => captcha._reset());

  it('accepts a solved challenge once', () => {
    const solution = solve(captcha.createChallenge({ maxNumber: 2000 }));
    expect(captcha.verifySolution(solution)).toBe(true);
    expect(captcha.verifySolution(solution)).toBe(false);
  });

  it('refuses a wrong number', () => {
    const solution = decode(
      solve(captcha.createChallenge({ maxNumber: 2000 }))
    );
    expect(
      captcha.verifySolution(
        encode({ ...solution, number: solution.number + 1 })
      )
    ).toBe(false);
  });

  it('refuses a challenge it did not sign', () => {
    const salt = `abc?expires=${Math.floor(Date.now() / 1000) + 60}`;
    const forged = {
      algorithm: 'SHA-256',
      challenge: sha256(salt + 5),
      number: 5,
      salt,
      signature: 'f'.repeat(64),
    };
    expect(captcha.verifySolution(encode(forged))).toBe(false);
  });

  it('refuses an expired challenge', () => {
    const challenge = captcha.createChallenge({
      maxNumber: 2000,
      now: Date.now() - 21 * 60 * 1000,
    });
    expect(captcha.verifySolution(solve(challenge))).toBe(false);
  });

  it('refuses rubbish', () => {
    expect(captcha.verifySolution(undefined)).toBe(false);
    expect(captcha.verifySolution('not base64 json')).toBe(false);
    expect(captcha.verifySolution({ algorithm: 'SHA-256' })).toBe(false);
  });
});
