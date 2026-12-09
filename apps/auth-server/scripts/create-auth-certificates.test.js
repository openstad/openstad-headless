import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const {
  SECRET_NAME,
  generateKeyPair,
  createKubernetesRequest,
  ensureAuthCertificates,
} = require('./create-auth-certificates');

const decode = (value) => Buffer.from(value, 'base64').toString('utf8');
const log = () => {};

const fakeRequest = (responses) => {
  const queue = [...responses];
  return vi.fn(async () => queue.shift());
};

describe('generateKeyPair', () => {
  it('creates a key pair that signs and verifies RS256 tokens', () => {
    const { privateKey, publicKey } = generateKeyPair();

    expect(privateKey).toContain('-----BEGIN PRIVATE KEY-----');
    expect(publicKey).toContain('-----BEGIN PUBLIC KEY-----');

    const token = jwt.sign({ sub: 'user-1' }, privateKey, {
      algorithm: 'RS256',
    });
    expect(jwt.verify(token, publicKey).sub).toBe('user-1');
  });

  it('does not verify tokens signed with another key', () => {
    const first = generateKeyPair();
    const second = generateKeyPair();
    const token = jwt.sign({ sub: 'user-1' }, first.privateKey, {
      algorithm: 'RS256',
    });

    expect(() => jwt.verify(token, second.publicKey)).toThrow();
  });
});

describe('ensureAuthCertificates', () => {
  it('skips when the secret already exists', async () => {
    const request = fakeRequest([{ status: 200, body: {} }]);

    await expect(
      ensureAuthCertificates({ request, namespace: 'openstad', log })
    ).resolves.toBe('skipped');

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith({
      method: 'GET',
      path: `/api/v1/namespaces/openstad/secrets/${SECRET_NAME}`,
    });
  });

  it('creates the secret with a matching key pair when it is missing', async () => {
    const request = fakeRequest([
      { status: 404, body: { message: 'not found' } },
      { status: 201, body: {} },
    ]);

    await expect(
      ensureAuthCertificates({ request, namespace: 'openstad', log })
    ).resolves.toBe('created');

    const post = request.mock.calls[1][0];
    expect(post.method).toBe('POST');
    expect(post.path).toBe('/api/v1/namespaces/openstad/secrets');
    expect(post.body.metadata).toEqual({
      name: SECRET_NAME,
      namespace: 'openstad',
    });
    expect(Object.keys(post.body.data).sort()).toEqual([
      'certificate.pem',
      'privatekey.pem',
    ]);

    const token = jwt.sign(
      { sub: 'user-2' },
      decode(post.body.data['privatekey.pem']),
      { algorithm: 'RS256' }
    );
    expect(
      jwt.verify(token, decode(post.body.data['certificate.pem'])).sub
    ).toBe('user-2');
  });

  it('skips when another process created the secret in the meantime', async () => {
    const request = fakeRequest([
      { status: 404, body: {} },
      { status: 409, body: { message: 'already exists' } },
    ]);

    await expect(
      ensureAuthCertificates({ request, namespace: 'openstad', log })
    ).resolves.toBe('skipped');
  });

  it('fails with the Kubernetes message when reading the secret is not allowed', async () => {
    const request = fakeRequest([
      { status: 403, body: { message: 'secrets is forbidden' } },
    ]);

    await expect(
      ensureAuthCertificates({ request, namespace: 'openstad', log })
    ).rejects.toThrow(
      `Reading secret ${SECRET_NAME} failed with status 403: secrets is forbidden`
    );
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('fails with the Kubernetes message when creating the secret is rejected', async () => {
    const request = fakeRequest([
      { status: 404, body: {} },
      { status: 422, body: { message: 'Secret is invalid' } },
    ]);

    await expect(
      ensureAuthCertificates({ request, namespace: 'openstad', log })
    ).rejects.toThrow(
      `Creating secret ${SECRET_NAME} failed with status 422: Secret is invalid`
    );
  });
});

describe('createKubernetesRequest', () => {
  it('fails clearly when not running inside a Kubernetes pod', () => {
    expect(() => createKubernetesRequest({ env: {} })).toThrow(
      'KUBERNETES_SERVICE_HOST and KUBERNETES_SERVICE_PORT must be set'
    );
  });

  it('fails clearly when the service port is missing', () => {
    expect(() =>
      createKubernetesRequest({ env: { KUBERNETES_SERVICE_HOST: '10.0.0.1' } })
    ).toThrow(
      'KUBERNETES_SERVICE_HOST and KUBERNETES_SERVICE_PORT must be set'
    );
  });
});
