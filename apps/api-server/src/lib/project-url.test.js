import { describe, expect, it } from 'vitest';

const { isValidProjectUrl } = require('./project-url');

describe('isValidProjectUrl', () => {
  it.each([
    'example.com',
    'www.example.com/',
    'sub.example.com/pad/sub',
    'localhost:31490',
    'Example.COM',
  ])('accepts %s', (url) => {
    expect(isValidProjectUrl(url)).toBe(true);
  });

  it.each([
    'victim.example#x',
    'victim.example?x=1',
    'evil.example@victim.example',
    'victim.example\\@evil.example',
    'victim.example evil',
    'example.com:abc',
    '',
    null,
    42,
  ])('rejects %s', (url) => {
    expect(isValidProjectUrl(url)).toBe(false);
  });
});
