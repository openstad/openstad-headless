const { parseHost } = require('@openstad-headless/lib/allowed-domains');

// Read certificate config from new path with fallback to root-level for backwards compat
const getCertificateConfig = (projectConfig) => {
  const certs = projectConfig?.certificates || {};
  return {
    certificateMethod:
      certs.certificateMethod ||
      projectConfig?.certificateMethod ||
      'cert-manager',
    externalCertSlug:
      certs.externalCertSlug || projectConfig?.externalCertSlug || '',
  };
};

// Build annotations and ingressClassName for ingress resources
const buildIngressConfig = (useClusterIssuer, useExternalCerts) => {
  const prodIssuerName =
    useClusterIssuer && !useExternalCerts
      ? process.env.KUBERNETES_INGRESS_ISSUER_NAME ||
        'openstad-letsencrypt-prod'
      : null;

  const annotations = process.env.KUBERNETES_INGRESS_DEFAULT_ANNOTATIONS
    ? JSON.parse(process.env.KUBERNETES_INGRESS_DEFAULT_ANNOTATIONS)
    : {
        'kubernetes.io/ingress.class': 'nginx',
        'nginx.ingress.kubernetes.io/from-to-www-redirect': 'true',
        'nginx.ingress.kubernetes.io/proxy-body-size': '128m',
        'nginx.ingress.kubernetes.io/configuration-snippet': `more_set_headers "X-Content-Type-Options: nosniff";
        more_set_headers "X-Frame-Options: SAMEORIGIN";
        more_set_headers "X-Xss-Protection: 0";
        more_set_headers "Referrer-Policy: same-origin";`,
      };

  if (useExternalCerts) {
    delete annotations['cert-manager.io/cluster-issuer'];
  }

  if (
    useClusterIssuer &&
    !!prodIssuerName &&
    !annotations['cert-manager.io/cluster-issuer']
  ) {
    annotations['cert-manager.io/cluster-issuer'] = prodIssuerName;
  }

  const ingressClassName = process.env.KUBERNETES_INGRESS_CLASS_NAME || null;

  return { annotations, ingressClassName };
};

// Normalize project.url for ingress host usage and detect subpath-based setups.
const normalizeProjectUrlForIngress = (projectUrl) => {
  if (!projectUrl || typeof projectUrl !== 'string') {
    return { host: '', hasPath: false };
  }

  const trimmed = projectUrl.trim();
  if (!trimmed) {
    return { host: '', hasPath: false };
  }

  try {
    const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    const pathname = parsed.pathname || '/';
    return {
      host: parsed.host,
      hasPath: pathname !== '/' && pathname !== '',
    };
  } catch (error) {
    // Fallback for malformed values: split on first slash and infer subpath.
    const [host] = trimmed.split('/');
    return {
      host: host || '',
      hasPath: trimmed.includes('/'),
    };
  }
};

// Project config keys that select which Ingress and TLS secret are managed;
// only superusers may write them
const INFRA_CONFIG_KEYS = ['uniqueId', 'tlsSecretName', 'tlsExtraDomains'];

const PROJECT_ID_LABEL = 'openstad.org/project-id';

// An ingress may only be changed or deleted by the project it was created for.
// Ingresses created before the project label existed are only accepted (and
// labeled by the caller) when Openstad created them and they already serve the
// project's host, so a project cannot claim another project's ingress by name.
const ownsIngress = (ingress, projectId, host) => {
  const labels = ingress?.metadata?.labels || {};
  if (labels['app.kubernetes.io/managed-by'] !== 'Openstad') return false;
  if (PROJECT_ID_LABEL in labels)
    return labels[PROJECT_ID_LABEL] === String(projectId);
  return (
    !!host && (ingress.spec?.rules || []).some((rule) => rule.host === host)
  );
};

const SERVICE_URL_ENV_KEYS = [
  'URL',
  'ADMIN_DOMAIN',
  'AUTH_ADAPTER_OPENSTAD_SERVERURL',
  'IMAGE_APP_URL',
];

const isServiceHost = (host) =>
  SERVICE_URL_ENV_KEYS.map((key) => parseHost(process.env[key]))
    .filter(Boolean)
    .includes(host);

module.exports = {
  INFRA_CONFIG_KEYS,
  PROJECT_ID_LABEL,
  isServiceHost,
  ownsIngress,
  getCertificateConfig,
  buildIngressConfig,
  normalizeProjectUrlForIngress,
};
