import { describe, expect, it } from 'vitest';

const { extractComponentUrl, isAllowedComponentUrl } = require('./lib');

const API = 'https://api.example.org';

describe('extractComponentUrl', () => {
  it('returns a bare url', () => {
    expect(extractComponentUrl(' https://api.example.org/widget/1 ')).toBe(
      'https://api.example.org/widget/1'
    );
  });

  it('extracts the src of a pasted script tag', () => {
    expect(
      extractComponentUrl(
        '<script src="https://api.example.org/widget/1"></script>'
      )
    ).toBe('https://api.example.org/widget/1');
  });
});

describe('isAllowedComponentUrl', () => {
  it('allows the api origin', () => {
    expect(isAllowedComponentUrl(`${API}/widget/1`, API)).toBe(true);
  });

  it.each([
    'http://localhost:8765/poc.js',
    'https://api.example.org.evil.test/x.js',
    'https://api.example.org@evil.test/x.js',
    'http://api.example.org/widget/1',
    'javascript:alert(1)',
    'data:text/javascript,alert(1)',
    '//evil.test/x.js',
    '',
  ])('rejects %s', (url) => {
    expect(isAllowedComponentUrl(url, API)).toBe(false);
  });

  it('rejects everything without a valid API_URL', () => {
    expect(isAllowedComponentUrl(`${API}/widget/1`, undefined)).toBe(false);
  });
});
