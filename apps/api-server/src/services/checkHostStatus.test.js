import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// Import pure helpers directly (no db dependency)
import {
  buildIngressConfig,
  getCertificateConfig,
  isServiceHost,
  normalizeProjectUrlForIngress,
  ownsIngress,
} from './checkHostStatusHelpers.js';

// ---- Env helpers ----
const savedEnv = {};
let envKeysSet = [];

function setEnv(key, value) {
  if (!(key in savedEnv)) savedEnv[key] = process.env[key];
  envKeysSet.push(key);
  process.env[key] = value;
}

function restoreEnv() {
  for (const key of envKeysSet) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  envKeysSet = [];
}

afterEach(() => {
  restoreEnv();
});

// ---- getCertificateConfig ----
describe('getCertificateConfig', () => {
  test('reads from new certificates path', () => {
    expect(
      getCertificateConfig({
        certificates: {
          certificateMethod: 'external',
          externalCertSlug: 'my-slug',
        },
      })
    ).toEqual({ certificateMethod: 'external', externalCertSlug: 'my-slug' });
  });

  test('falls back to root-level config', () => {
    expect(
      getCertificateConfig({
        certificateMethod: 'external',
        externalCertSlug: 'old-slug',
      })
    ).toEqual({ certificateMethod: 'external', externalCertSlug: 'old-slug' });
  });

  test('new path takes precedence over root-level', () => {
    expect(
      getCertificateConfig({
        certificateMethod: 'cert-manager',
        externalCertSlug: 'old',
        certificates: {
          certificateMethod: 'external',
          externalCertSlug: 'new',
        },
      })
    ).toEqual({ certificateMethod: 'external', externalCertSlug: 'new' });
  });

  test('returns defaults when no config present', () => {
    expect(getCertificateConfig({})).toEqual({
      certificateMethod: 'cert-manager',
      externalCertSlug: '',
    });
  });

  test('handles null/undefined config', () => {
    const defaults = {
      certificateMethod: 'cert-manager',
      externalCertSlug: '',
    };
    expect(getCertificateConfig(null)).toEqual(defaults);
    expect(getCertificateConfig(undefined)).toEqual(defaults);
  });
});

// ---- buildIngressConfig ----
describe('buildIngressConfig', () => {
  test('cert-manager with cluster issuer', () => {
    const { annotations } = buildIngressConfig(true, false);
    expect(annotations['cert-manager.io/cluster-issuer']).toBe(
      'openstad-letsencrypt-prod'
    );
    expect(annotations['kubernetes.io/ingress.class']).toBe('nginx');
  });

  test('cert-manager with custom issuer name from env', () => {
    setEnv('KUBERNETES_INGRESS_ISSUER_NAME', 'my-issuer');
    const { annotations } = buildIngressConfig(true, false);
    expect(annotations['cert-manager.io/cluster-issuer']).toBe('my-issuer');
  });

  test('external cert has no cluster-issuer', () => {
    const { annotations } = buildIngressConfig(false, true);
    expect(annotations['cert-manager.io/cluster-issuer']).toBeUndefined();
  });

  test('external cert removes cluster-issuer from custom annotations', () => {
    setEnv(
      'KUBERNETES_INGRESS_DEFAULT_ANNOTATIONS',
      JSON.stringify({
        'cert-manager.io/cluster-issuer': 'should-be-removed',
        'custom/annotation': 'keep',
      })
    );
    const { annotations } = buildIngressConfig(false, true);
    expect(annotations['cert-manager.io/cluster-issuer']).toBeUndefined();
    expect(annotations['custom/annotation']).toBe('keep');
  });

  test('ingressClassName from env', () => {
    setEnv('KUBERNETES_INGRESS_CLASS_NAME', 'traefik');
    expect(buildIngressConfig(false, false).ingressClassName).toBe('traefik');
  });

  test('ingressClassName null when env not set', () => {
    delete process.env.KUBERNETES_INGRESS_CLASS_NAME;
    expect(buildIngressConfig(false, false).ingressClassName).toBeNull();
  });

  test('custom annotations from env override defaults', () => {
    setEnv(
      'KUBERNETES_INGRESS_DEFAULT_ANNOTATIONS',
      JSON.stringify({ 'custom/key': 'value' })
    );
    const { annotations } = buildIngressConfig(false, false);
    expect(annotations['custom/key']).toBe('value');
    expect(annotations['kubernetes.io/ingress.class']).toBeUndefined();
  });

  test('no cluster issuer when useClusterIssuer is false', () => {
    const { annotations } = buildIngressConfig(false, false);
    expect(annotations['cert-manager.io/cluster-issuer']).toBeUndefined();
  });

  test('does not add cluster-issuer when already in custom annotations', () => {
    setEnv(
      'KUBERNETES_INGRESS_DEFAULT_ANNOTATIONS',
      JSON.stringify({
        'cert-manager.io/cluster-issuer': 'pre-existing-issuer',
      })
    );
    const { annotations } = buildIngressConfig(true, false);
    expect(annotations['cert-manager.io/cluster-issuer']).toBe(
      'pre-existing-issuer'
    );
  });
});

// ---- normalizeProjectUrlForIngress ----
describe('normalizeProjectUrlForIngress', () => {
  test('detects host-only values as non-subpath', () => {
    expect(normalizeProjectUrlForIngress('site.openstad.nl')).toEqual({
      host: 'site.openstad.nl',
      hasPath: false,
    });
  });

  test('detects subdirectory values and extracts host', () => {
    expect(normalizeProjectUrlForIngress('site.openstad.nl/demo')).toEqual({
      host: 'site.openstad.nl',
      hasPath: true,
    });
  });

  test('supports protocol-prefixed URLs', () => {
    expect(
      normalizeProjectUrlForIngress('https://site.openstad.nl/demo')
    ).toEqual({
      host: 'site.openstad.nl',
      hasPath: true,
    });
  });
});

describe('isServiceHost', () => {
  const serviceEnv = {
    URL: 'https://api.site.nl',
    ADMIN_DOMAIN: 'admin.site.nl',
    AUTH_ADAPTER_OPENSTAD_SERVERURL: 'https://auth.site.nl',
    IMAGE_APP_URL: 'https://img.site.nl',
  };

  test('recognizes the api, admin, auth and image hosts', () => {
    for (const [key, value] of Object.entries(serviceEnv)) setEnv(key, value);

    expect(isServiceHost('api.site.nl')).toBe(true);
    expect(isServiceHost('admin.site.nl')).toBe(true);
    expect(isServiceHost('auth.site.nl')).toBe(true);
    expect(isServiceHost('img.site.nl')).toBe(true);
  });

  test('does not match the cms host or a project host', () => {
    for (const [key, value] of Object.entries(serviceEnv)) setEnv(key, value);
    setEnv('CMS_URL', 'https://site.nl');

    expect(isServiceHost('site.nl')).toBe(false);
    expect(isServiceHost('project.site.nl')).toBe(false);
  });

  test('matches nothing when the service urls are not set', () => {
    for (const key of Object.keys(serviceEnv)) {
      setEnv(key, '');
      delete process.env[key];
    }

    expect(isServiceHost('admin.site.nl')).toBe(false);
  });
});

// ---- ownsIngress ----
describe('ownsIngress', () => {
  const ingress = (labels, host = 'a.example') => ({
    metadata: { labels },
    spec: { rules: [{ host }] },
  });
  const managed = { 'app.kubernetes.io/managed-by': 'Openstad' };
  const helm = { 'app.kubernetes.io/managed-by': 'Helm' };

  test('rejects ingresses not created by Openstad (e.g. Helm platform ingresses)', () => {
    expect(ownsIngress(ingress(helm), 1, 'a.example')).toBe(false);
    expect(ownsIngress(ingress(undefined), 1, 'a.example')).toBe(false);
    expect(
      ownsIngress(
        ingress({ ...helm, 'openstad.org/project-id': '1' }),
        1,
        'a.example'
      )
    ).toBe(false);
  });

  test('rejects an ingress that belongs to another project', () => {
    expect(
      ownsIngress(
        ingress({ ...managed, 'openstad.org/project-id': '2' }),
        1,
        'a.example'
      )
    ).toBe(false);
  });

  test('accepts the own ingress, also after a url change', () => {
    expect(
      ownsIngress(
        ingress({ ...managed, 'openstad.org/project-id': '1' }),
        1,
        'new.example'
      )
    ).toBe(true);
  });

  test('accepts a legacy Openstad ingress only when it serves the project host', () => {
    expect(ownsIngress(ingress(managed), 1, 'a.example')).toBe(true);
    expect(ownsIngress(ingress(managed), 1, 'other.example')).toBe(false);
    expect(ownsIngress(ingress(managed), 1, undefined)).toBe(false);
    expect(ownsIngress({ metadata: { labels: managed } }, 1, 'a.example')).toBe(
      false
    );
  });
});
