import { describe, expect, it } from 'vitest';

import { isCrossOriginProxyRequest } from './is-cross-origin-proxy-request';

const own = 'https://admin.example.nl';
const headers = (init: Record<string, string>) => new Headers(init);

describe('isCrossOriginProxyRequest', () => {
  it('lets the admin call its own proxy', () => {
    expect(
      isCrossOriginProxyRequest(
        headers({ 'sec-fetch-site': 'same-origin' }),
        own
      )
    ).toBe(false);
  });

  it('lets a typed url or bookmark through', () => {
    expect(
      isCrossOriginProxyRequest(headers({ 'sec-fetch-site': 'none' }), own)
    ).toBe(false);
  });

  it('blocks a page on a sibling subdomain', () => {
    expect(
      isCrossOriginProxyRequest(headers({ 'sec-fetch-site': 'same-site' }), own)
    ).toBe(true);
  });

  it('blocks any other website', () => {
    expect(
      isCrossOriginProxyRequest(
        headers({ 'sec-fetch-site': 'cross-site' }),
        own
      )
    ).toBe(true);
  });

  it('uses the Origin header when the browser sends no Sec-Fetch-Site', () => {
    expect(
      isCrossOriginProxyRequest(
        headers({ origin: 'https://evil.example' }),
        own
      )
    ).toBe(true);
    expect(isCrossOriginProxyRequest(headers({ origin: own }), own)).toBe(
      false
    );
  });
});
