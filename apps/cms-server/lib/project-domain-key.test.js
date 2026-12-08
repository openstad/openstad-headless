import { describe, expect, it } from 'vitest';

const { projectDomainKey } = require('./project-domain-key');

describe('projectDomainKey', () => {
  it('returns host and path', () => {
    expect(projectDomainKey('https://example.com')).toBe('example.com');
    expect(projectDomainKey('https://example.com/')).toBe('example.com');
    expect(projectDomainKey('http://localhost:3000/a/b')).toBe(
      'localhost:3000/a/b'
    );
  });

  it('refuses urls whose parsed host differs from the stored value', () => {
    expect(projectDomainKey('https://victim.example#x')).toBeNull();
    expect(projectDomainKey('https://victim.example?x=1')).toBeNull();
    expect(projectDomainKey('https://evil.example@victim.example')).toBeNull();
    expect(projectDomainKey('')).toBeNull();
  });
});
