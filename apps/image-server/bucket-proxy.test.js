import { Writable } from 'stream';
import { expect, test, vi } from 'vitest';

import { bucketFolderHandler } from './bucket-proxy';

const endpoint = 'https://bucket.example.com';
const csp =
  "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox";

class FakeResponse extends Writable {
  constructor() {
    super();
    this.statusCode = 200;
    this.headers = {};
    this.chunks = [];
    this.sentBody = undefined;
  }

  _write(chunk, encoding, callback) {
    this.chunks.push(Buffer.from(chunk));
    callback();
  }

  status(code) {
    this.statusCode = code;
    return this;
  }

  send(body) {
    this.sentBody = body;
    this.end();
    return this;
  }

  set(headers) {
    Object.assign(this.headers, headers);
    return this;
  }

  setHeader(name, value) {
    this.headers[name] = value;
  }

  get body() {
    return Buffer.concat(this.chunks).toString();
  }
}

const run = async (handler, path) => {
  const res = new FakeResponse();
  const finished = new Promise((resolve) => res.on('finish', resolve));
  await handler({ path }, res);
  await finished;
  return res;
};

const upstream = (body, init = {}) =>
  vi.fn().mockResolvedValue(new Response(body, init));

const handlerFor = (folder, fetchImpl, options = {}) =>
  bucketFolderHandler({
    folder,
    isEnabled: () => true,
    getEndpoint: () => endpoint,
    fetchImpl,
    ...options,
  });

test('serves an export from the exports folder without caching', async () => {
  const fetchImpl = upstream('export-data', {
    headers: { 'content-length': '11' },
  });
  const res = await run(
    handlerFor('exports', fetchImpl, { cacheControl: 'no-store' }),
    '/exports/site-page-export-20261207-abc.tar.gz'
  );

  expect(fetchImpl).toHaveBeenCalledWith(
    `${endpoint}/exports/site-page-export-20261207-abc.tar.gz`
  );
  expect(res.statusCode).toBe(200);
  expect(res.headers['Content-Type']).toBe('application/gzip');
  expect(res.headers['Cache-Control']).toBe('no-store');
  expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
  expect(res.headers['Content-Length']).toBe('11');
  expect(res.body).toBe('export-data');
});

test('keeps caching and the script sandbox on attachments', async () => {
  const fetchImpl = upstream('<svg/>');
  const res = await run(
    handlerFor('attachments', fetchImpl),
    '/attachments/logo.svg'
  );

  expect(fetchImpl).toHaveBeenCalledWith(`${endpoint}/attachments/logo.svg`);
  expect(res.headers['Content-Type']).toBe('image/svg+xml');
  expect(res.headers['Cache-Control']).toBe('public, max-age=86400');
  expect(res.headers['Content-Security-Policy']).toBe(csp);
  expect(res.body).toBe('<svg/>');
});

test('drops the upstream length when the body was decoded', async () => {
  const fetchImpl = upstream('<svg/>', {
    headers: { 'content-length': '3', 'content-encoding': 'gzip' },
  });
  const res = await run(
    handlerFor('attachments', fetchImpl),
    '/attachments/logo.svg'
  );

  expect(res.headers).not.toHaveProperty('Content-Length');
});

test('refuses paths that leave the folder without fetching', async () => {
  for (const path of [
    '/exports/%2e%2e/attachments/x.pdf',
    '/exports/../attachments/x.pdf',
    '/exports/a%23b',
    '/exports/',
  ]) {
    const fetchImpl = vi.fn();
    const res = await run(handlerFor('exports', fetchImpl), path);

    expect(res.statusCode, path).toBe(403);
    expect(fetchImpl, path).not.toHaveBeenCalled();
  }
});

test('answers 404 when S3 is not enabled', async () => {
  const fetchImpl = vi.fn();
  const res = await run(
    handlerFor('exports', fetchImpl, { isEnabled: () => false }),
    '/exports/a.tar.gz'
  );

  expect(res.statusCode).toBe(404);
  expect(fetchImpl).not.toHaveBeenCalled();
});

test('passes an upstream 404 on', async () => {
  const fetchImpl = upstream('missing', { status: 404 });
  const res = await run(
    handlerFor('exports', fetchImpl),
    '/exports/gone.tar.gz'
  );

  expect(res.statusCode).toBe(404);
  expect(res.sentBody).toBe('File not found');
});

test('answers 502 when the bucket cannot be reached', async () => {
  const fetchImpl = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = await run(handlerFor('exports', fetchImpl), '/exports/a.tar.gz');

  expect(res.statusCode).toBe(502);
});

test('keeps running when the client disconnects before the bucket answers', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = new FakeResponse();
  const cancel = vi.fn();
  const fetchImpl = vi.fn().mockImplementation(async () => {
    res.destroy();
    return new Response(new ReadableStream({ cancel }));
  });

  await expect(
    handlerFor('exports', fetchImpl)({ path: '/exports/a.tar.gz' }, res)
  ).resolves.toBeUndefined();
  expect(cancel).toHaveBeenCalled();
});
