const crypto = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');

const SECRET_NAME = 'openstad-auth-certificates';
const SERVICE_ACCOUNT_DIR = '/var/run/secrets/kubernetes.io/serviceaccount';
const REQUEST_TIMEOUT_MS = 30000;

const generateKeyPair = () =>
  crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

const toBase64 = (value) => Buffer.from(value, 'utf8').toString('base64');

const buildSecret = (name, namespace, { privateKey, publicKey }) => ({
  apiVersion: 'v1',
  kind: 'Secret',
  type: 'Opaque',
  metadata: { name, namespace },
  data: {
    'privatekey.pem': toBase64(privateKey),
    'certificate.pem': toBase64(publicKey),
  },
});

const parseBody = (text) => {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

const createKubernetesRequest = ({
  serviceAccountDir = SERVICE_ACCOUNT_DIR,
  env = process.env,
} = {}) => {
  const host = env.KUBERNETES_SERVICE_HOST;
  const port = env.KUBERNETES_SERVICE_PORT;
  if (!host || !port) {
    throw new Error(
      'KUBERNETES_SERVICE_HOST and KUBERNETES_SERVICE_PORT must be set, this script must run inside a Kubernetes pod'
    );
  }
  const token = fs.readFileSync(`${serviceAccountDir}/token`, 'utf8').trim();
  const ca = fs.readFileSync(`${serviceAccountDir}/ca.crt`);

  return ({ method, path, body }) =>
    new Promise((resolve, reject) => {
      const payload = body ? JSON.stringify(body) : null;
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      };
      if (payload) {
        headers['Content-Type'] = 'application/json';
        headers['Content-Length'] = Buffer.byteLength(payload);
      }
      const req = https.request(
        { host, port, method, path, ca, headers },
        (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('error', reject);
          res.on('end', () =>
            resolve({
              status: res.statusCode,
              body: parseBody(Buffer.concat(chunks).toString('utf8')),
            })
          );
        }
      );
      req.on('error', reject);
      req.setTimeout(REQUEST_TIMEOUT_MS, () =>
        req.destroy(
          new Error(
            `Kubernetes API request timed out after ${REQUEST_TIMEOUT_MS}ms`
          )
        )
      );
      if (payload) req.write(payload);
      req.end();
    });
};

const failure = (action, response) => {
  const message =
    response.body && response.body.message
      ? response.body.message
      : 'no message';
  return new Error(
    `${action} failed with status ${response.status}: ${message}`
  );
};

const ensureAuthCertificates = async ({
  request,
  namespace,
  secretName = SECRET_NAME,
  log = console.log,
}) => {
  const secretsPath = `/api/v1/namespaces/${encodeURIComponent(namespace)}/secrets`;

  const existing = await request({
    method: 'GET',
    path: `${secretsPath}/${encodeURIComponent(secretName)}`,
  });
  if (existing.status === 200) {
    log(
      `Secret ${secretName} already exists in namespace ${namespace}, skipping`
    );
    return 'skipped';
  }
  if (existing.status !== 404) {
    throw failure(`Reading secret ${secretName}`, existing);
  }

  const created = await request({
    method: 'POST',
    path: secretsPath,
    body: buildSecret(secretName, namespace, generateKeyPair()),
  });
  if (created.status === 201) {
    log(`Created secret ${secretName} in namespace ${namespace}`);
    return 'created';
  }
  if (created.status === 409) {
    log(
      `Secret ${secretName} was created in namespace ${namespace} by another process, skipping`
    );
    return 'skipped';
  }
  throw failure(`Creating secret ${secretName}`, created);
};

if (require.main === module) {
  (async () => {
    try {
      const namespace = fs
        .readFileSync(`${SERVICE_ACCOUNT_DIR}/namespace`, 'utf8')
        .trim();
      await ensureAuthCertificates({
        request: createKubernetesRequest(),
        namespace,
      });
      process.exit(0);
    } catch (err) {
      console.error(`Could not create auth certificates: ${err.message}`);
      process.exit(1);
    }
  })();
}

module.exports = {
  SECRET_NAME,
  generateKeyPair,
  buildSecret,
  createKubernetesRequest,
  ensureAuthCertificates,
};
