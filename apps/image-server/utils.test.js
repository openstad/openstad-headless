import { expect, test } from 'vitest';

import {
  ALLOWED_IMAGE_EXTENSIONS,
  attachmentHeaders,
  createFilename,
  isAllowedImageUpload,
  isSafeDocumentPath,
  isSafeImageFileName,
  isSafeImageSteps,
  s3ImageKey,
  sanitizeFileName,
} from './utils';

test('sanitize file names', () => {
  expect(sanitizeFileName('my file@name!.txt')).toBe('my_file_name_txt');
  expect(sanitizeFileName('hello/world\\test')).toBe('hello_world_test');
  expect(sanitizeFileName('123-abc_DEF')).toBe('123-abc_DEF');
  expect(sanitizeFileName('$$$weird__name###')).toBe('_weird_name_');
});

test('createFilename keeps long file names within the filesystem limit', () => {
  const longName = `${'a'.repeat(250)}.pdf`;
  const result = createFilename(longName);

  expect(result.length).toBeLessThanOrEqual(255);
  expect(result.endsWith('.pdf')).toBe(true);
});

test('createFilename sanitizes forbidden characters in the base name and extension', () => {
  const withColon = createFilename('12:06 verslag.pdf');
  expect(withColon).toMatch(/^12_06_verslag-[0-9a-f-]{36}\.pdf$/);

  const withSlashInExtension = createFilename('rapport.p/df');
  expect(withSlashInExtension).toMatch(/^rapport-[0-9a-f-]{36}\.p_df$/);

  const withBackslash = createFilename('map\\bestand.docx');
  expect(withBackslash).toMatch(/^map_bestand-[0-9a-f-]{36}\.docx$/);

  const specialChars = createFilename('een *?"<>| naam.pdf');
  expect(specialChars).toMatch(/^een_naam-[0-9a-f-]{36}\.pdf$/);
});

test('the allowed image extensions do not include heic or heif', () => {
  expect(ALLOWED_IMAGE_EXTENSIONS).not.toContain('heic');
  expect(ALLOWED_IMAGE_EXTENSIONS).not.toContain('heif');
  expect(ALLOWED_IMAGE_EXTENSIONS).toContain('jpg');
});

test('isAllowedImageUpload accepts the supported image types', () => {
  expect(isAllowedImageUpload('foto.jpg', 'image/jpeg')).toBe(true);
  expect(isAllowedImageUpload('foto.JPEG', 'image/jpeg')).toBe(true);
  expect(isAllowedImageUpload('plaatje.png', 'image/png')).toBe(true);
  expect(isAllowedImageUpload('plaatje.webp', 'image/webp')).toBe(true);
  expect(isAllowedImageUpload('animatie.gif', 'image/gif')).toBe(true);
});

test('isAllowedImageUpload rejects heic and heif regardless of casing', () => {
  expect(isAllowedImageUpload('IMG_1234.heic', 'image/heic')).toBe(false);
  expect(isAllowedImageUpload('IMG_1234.HEIC', 'image/heic')).toBe(false);
  expect(isAllowedImageUpload('IMG_1234.heif', 'image/heif')).toBe(false);
});

test('isAllowedImageUpload rejects a heic mime type behind an allowed extension', () => {
  expect(isAllowedImageUpload('IMG_1234.jpg', 'image/heic')).toBe(false);
});

test('isAllowedImageUpload rejects an allowed extension behind an empty mime type', () => {
  expect(isAllowedImageUpload('IMG_1234.heic', '')).toBe(false);
  expect(isAllowedImageUpload('IMG_1234.heic', undefined)).toBe(false);
});

test('isAllowedImageUpload rejects names without a usable extension', () => {
  expect(isAllowedImageUpload('geen-extensie', 'image/jpeg')).toBe(false);
  expect(isAllowedImageUpload('', 'image/jpeg')).toBe(false);
  expect(isAllowedImageUpload(undefined, 'image/jpeg')).toBe(false);
});

test('isAllowedImageUpload rejects non image mime types', () => {
  expect(isAllowedImageUpload('script.jpg', 'application/javascript')).toBe(
    false
  );
});

test('isSafeImageFileName rejects traversal in any encoding', () => {
  for (const name of [
    '..',
    '%2e%2e/x.json',
    '%2E%2E',
    '../x.json',
    '/abs/x.json',
    'a/b.jpg',
    'a%5Cb.jpg',
    '%2e%2e%5cx',
    'a%00.jpg',
    '%zz',
    '',
  ]) {
    expect(isSafeImageFileName(name), name).toBe(false);
  }
  expect(isSafeImageFileName('photo-1_a.jpg')).toBe(true);
  expect(isSafeImageFileName('my%20photo.jpg?cache=false')).toBe(true);
});

test('s3ImageKey keeps legacy names and refuses unsafe ones', () => {
  for (const [name, key] of [
    ['2053_image_kopie(4)(1).jpg', '2053_image_kopie(4)(1).jpg'],
    ['1742_Hondenveldje_+_legenda.png', '1742_Hondenveldje_+_legenda.png'],
    ['730_Ont-moet_de_Aa-landen!.png', '730_Ont-moet_de_Aa-landen!.png'],
    ['1877_BOSK%E2%80%A2-x.jpg', '1877_BOSK%E2%80%A2-x.jpg'],
    ['878_Familienga%cc%88rten.jpeg', '878_Familienga%CC%88rten.jpeg'],
    ['my photo.jpg', 'my%20photo.jpg'],
    ['a%2Fb.jpg', 'a%252Fb.jpg'],
  ]) {
    expect(s3ImageKey(name), name).toBe(key);
  }
  for (const name of [
    '..',
    '%2e%2e',
    'a/b.jpg',
    'a%5Cb.jpg',
    'a%00.jpg',
    '%zz',
    '',
    'noext?acl',
    'x.jpg?v=1',
    'x.jpg#f',
  ]) {
    expect(s3ImageKey(name), name).toBe(null);
  }
});

test('isSafeImageSteps rejects raw output and oversized extend', () => {
  expect(isSafeImageSteps('rs=w:350,h:250')).toBe(true);
  expect(isSafeImageSteps('cr=l:10%25,t:10%25,w:50%25,h:50%25')).toBe(true);
  expect(isSafeImageSteps('exd=t:10,b:10/fm=f:webp')).toBe(true);
  expect(isSafeImageSteps('fm=f:raw')).toBe(false);
  expect(isSafeImageSteps('rs=w:10/fm=f:RAW')).toBe(false);
  expect(isSafeImageSteps('%66m=f:raw')).toBe(false);
  expect(isSafeImageSteps('exd=t:100000,b:100000')).toBe(false);
  expect(isSafeImageSteps('exd=t:2000,b:2000')).toBe(false);
  expect(isSafeImageSteps('exd=l:3000,r:900')).toBe(false);
  expect(isSafeImageSteps('exd=t:-5')).toBe(false);
  expect(isSafeImageSteps('rs=w:1/exd=t:1e9')).toBe(false);
  expect(isSafeImageSteps('rs=w:1\\fm=f:raw')).toBe(false);
  expect(isSafeImageSteps('rs=w:1%5Cfm=f:raw')).toBe(false);
  expect(isSafeImageSteps('rs=w:1%5cexd=t:9999')).toBe(false);
  for (const name of [
    'hasOwnProperty',
    '__defineGetter__',
    'constructor',
    '__proto__',
    'toString',
    '%5f%5fproto%5f%5f',
  ]) {
    expect(isSafeImageSteps(name)).toBe(false);
    expect(isSafeImageSteps('rs=w:1/' + name + '=a:b')).toBe(false);
  }
});

test('isSafeDocumentPath rejects percent-encoded dot-dot segments', () => {
  for (const p of [
    '%2e%2e/x.pdf',
    '%2E%2e/x.pdf',
    '.%2e/x.pdf',
    'a/%2e%2e/x.pdf',
    '..%2fx.pdf',
    '%2e%2e%5cx.pdf',
    '%zz',
    'a#/../x.pdf',
    'a%23b.pdf',
  ]) {
    expect(isSafeDocumentPath(p), p).toBe(false);
  }
  expect(isSafeDocumentPath('report-1.pdf')).toBe(true);
  expect(isSafeDocumentPath('my%20file.pdf')).toBe(true);
  expect(isSafeDocumentPath('x.pdf', 'https://b.s3.example.com')).toBe(true);
  expect(isSafeDocumentPath('x.pdf', 'https://s3.example.com/bucket')).toBe(
    true
  );
  expect(
    isSafeDocumentPath('%2e%2e/x.pdf', 'https://s3.example.com/bucket')
  ).toBe(false);
});

test('isSafeDocumentPath keeps requests inside the given folder', () => {
  const endpoint = 'https://b.s3.example.com';
  expect(
    isSafeDocumentPath('abc-photo.full.jpg', endpoint, 'attachments')
  ).toBe(true);
  for (const p of [
    '../images/x.jpg',
    '%2e%2e/documents/x.pdf',
    'a/../../x',
    '%2e%2e%2fx',
  ]) {
    expect(isSafeDocumentPath(p, endpoint, 'attachments'), p).toBe(false);
  }
});

test('attachmentHeaders sandboxes only files a browser can run script in', () => {
  const csp =
    "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox";

  for (const type of [
    'image/svg+xml',
    'text/html',
    'application/xhtml+xml',
    'text/xml',
    'application/xml',
  ]) {
    expect(attachmentHeaders(type)['Content-Security-Policy']).toBe(csp);
  }

  for (const type of [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'text/plain',
    'text/csv',
  ]) {
    expect(attachmentHeaders(type)).not.toHaveProperty(
      'Content-Security-Policy'
    );
  }
});

test('attachmentHeaders keeps type, cache and nosniff on every file', () => {
  expect(attachmentHeaders('application/pdf')).toEqual({
    'Content-Type': 'application/pdf',
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  });
  expect(attachmentHeaders(false)['Content-Type']).toBe(
    'application/octet-stream'
  );
});
