import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const authClientSync = require('./authClientSync');

describe('sanitizeAuthConfigForDuplication', () => {
  it('strips credentials and provider ids from every provider', () => {
    const input = {
      auth: {
        provider: {
          openstad: {
            clientId: 'a',
            clientSecret: 'b',
            client: {},
            authProviderId: 1,
            config: {
              clientId: 'c',
              clientSecret: 'd',
              authProviderId: 2,
              keep: 1,
            },
          },
        },
      },
    };
    const out = authClientSync.sanitizeAuthConfigForDuplication(input);
    const p = out.auth.provider.openstad;
    expect(p.clientId).toBeUndefined();
    expect(p.clientSecret).toBeUndefined();
    expect(p.client).toBeUndefined();
    expect(p.authProviderId).toBeUndefined();
    expect(p.config).toEqual({ keep: 1 });
  });

  it('does not mutate the input config', () => {
    const input = {
      auth: { provider: { openstad: { clientId: 'id' } } },
    };
    authClientSync.sanitizeAuthConfigForDuplication(input);
    expect(input.auth.provider.openstad.clientId).toBe('id');
  });

  it('handles missing auth config gracefully', () => {
    expect(authClientSync.sanitizeAuthConfigForDuplication(undefined)).toEqual(
      {}
    );
    expect(
      authClientSync.sanitizeAuthConfigForDuplication({ title: 'x' })
    ).toEqual({ title: 'x' });
  });
});

describe('stripAuthClientManagedFieldsFromProjectConfig', () => {
  it('removes managed fields and strips config only for sync-capable providers', () => {
    const config = {
      _providersForConfigStrip: { openstad: true, oidc: false },
      auth: {
        provider: {
          openstad: {
            name: 'n',
            description: 'd',
            siteUrl: 's',
            allowedDomains: [],
            config: { x: 1 },
          },
          oidc: { name: 'n2', config: { y: 2 } },
        },
      },
    };
    const out =
      authClientSync.stripAuthClientManagedFieldsFromProjectConfig(config);
    expect(out.auth.provider.openstad.name).toBeUndefined();
    expect(out.auth.provider.openstad.config).toBeUndefined(); // sync-capable → stripped
    expect(out.auth.provider.oidc.config).toEqual({ y: 2 }); // not sync-capable → preserved
    expect(out._providersForConfigStrip).toBeUndefined();
  });

  it('returns config untouched when there is no auth provider', () => {
    const config = { foo: 'bar' };
    expect(
      authClientSync.stripAuthClientManagedFieldsFromProjectConfig(config)
    ).toBe(config);
  });
});

describe('buildAuthProviderSyncConfig', () => {
  it('returns a clone of the fallback config when no source project', async () => {
    const fallback = { openstad: { config: { a: 1 } } };
    const out = await authClientSync.buildAuthProviderSyncConfig({
      sourceProject: null,
      fallbackProviderConfig: fallback,
    });
    expect(out).toEqual(fallback);
    expect(out).not.toBe(fallback);
  });
});
