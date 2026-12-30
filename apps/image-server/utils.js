const crypto = require('crypto');
const s3 = require('./s3');

/**
 * Extensions the image server is able to both store and serve. Shared by the
 * upload filter and the image read route so a file can never be accepted on
 * upload and then rejected on every read.
 *
 * HEIC and HEIF are absent on purpose: the prebuilt sharp/libvips used here and
 * in the Docker image carries no HEVC codec, so image-steam cannot decode them,
 * and only Safari renders them in an img element.
 */
const ALLOWED_IMAGE_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'gif',
  'bmp',
  'webp',
  'tiff',
];

const REJECTED_IMAGE_MIME_TYPES = [
  'image/heic',
  'image/heic-sequence',
  'image/heif',
  'image/heif-sequence',
];

const getFileExtension = (fileName) => {
  if (typeof fileName !== 'string' || !fileName.includes('.')) {
    return null;
  }
  const extension = fileName.split('.').pop().toLowerCase();
  return extension.length > 0 ? extension : null;
};

/**
 * Whether an uploaded file may be stored as an image. Both the reported mime
 * type and the extension have to describe a supported format, so a mismatch
 * such as IMG_1234.jpg sent as image/heic is refused.
 */
const isAllowedImageUpload = (fileName, mimeType) => {
  if (typeof mimeType !== 'string' || !mimeType.startsWith('image/')) {
    return false;
  }
  if (REJECTED_IMAGE_MIME_TYPES.includes(mimeType.toLowerCase())) {
    return false;
  }
  const extension = getFileExtension(fileName);
  return extension !== null && ALLOWED_IMAGE_EXTENSIONS.includes(extension);
};

const sanitizeFileName = (fileName) => {
  if (!fileName) {
    return fileName;
  }
  let sanitizedFileName = fileName.replace(/[^a-z0-9_\-]/gi, '_');
  return sanitizedFileName.replace(/_+/g, '_');
};

const MAX_FILENAME_LENGTH = 255;

const createFilename = (originalFileName) => {
  const fileExtension = sanitizeFileName(originalFileName.split('.').pop());
  const fileNameWithoutExtension =
    originalFileName.substring(0, originalFileName.lastIndexOf('.')) ||
    originalFileName;
  const sanitizedFileName = sanitizeFileName(fileNameWithoutExtension);

  const randomUUID = crypto.randomUUID();

  const suffixLength = randomUUID.length + fileExtension.length + 2;
  const maxBaseLength = Math.max(0, MAX_FILENAME_LENGTH - suffixLength);
  const truncatedFileName = sanitizedFileName.slice(0, maxBaseLength);

  return `${truncatedFileName}-${randomUUID}.${fileExtension}`;
};

const getFileUrl = (file, fileType = 'image') => {
  let url = `${process.env.APP_URL}/${fileType}/${sanitizeFileName(
    file.filename
  )}`;

  if (s3.isEnabled()) {
    // fileName is already sanitized in S3 setup
    // remove folder prefix set in key (/documents or /images)
    const newFileName = file.key.replace(new RegExp(`^${fileType}s/`), '');
    url = `${process.env.APP_URL}/${fileType}/${newFileName}`;
  }

  return url;
};

const MAX_EXTEND_PX = 3840; // matches image-steam's default maxSize

/**
 * Whether the file-name part of an image url stays a single file name inside
 * the images directory. The name is decoded the way image-steam decodes it
 * (decodeURI), so %2e%2e cannot hide a dot-dot segment.
 */
const isSafeImageFileName = (rawName) => {
  let name;
  try {
    name = decodeURI(String(rawName).split('?')[0]);
  } catch (e) {
    return false;
  }
  return (
    name.length > 0 && name !== '.' && name !== '..' && !/[\\/\0]/.test(name)
  );
};

const s3ImageKey = (rawName) => {
  const name = String(rawName);
  if (/[?#]/.test(name) || !isSafeImageFileName(name)) return null;
  return encodeURI(decodeURI(name));
};

/**
 * Whether the image-steam steps (the part after "/:/") are acceptable:
 * no raw output and no extend larger than the maximum image size per axis.
 * Unknown steps are left to image-steam, which rejects them itself.
 */
const isSafeImageSteps = (rawSteps) => {
  // url.parse may treat a backslash as a path separator
  if (/\\|%5c/i.test(String(rawSteps))) return false;
  let steps;
  try {
    steps = decodeURI(String(rawSteps).split('?')[0]);
  } catch (e) {
    return false;
  }
  for (const step of steps.split('/')) {
    const [name, params = ''] = step.split('=');
    // image-steam looks step names up on plain objects, so inherited names
    // (hasOwnProperty, __defineGetter__) would run as commands
    if (name in Object.prototype) return false;
    const values = {};
    for (const param of params.split(',')) {
      const [key, value] = param.split(':');
      values[key] = value;
    }
    if (name === 'fm' && String(values.f).toLowerCase() === 'raw') {
      return false;
    }
    if (name === 'exd') {
      for (const key of ['t', 'b', 'l', 'r']) {
        if (values[key] === undefined) continue;
        if (!/^\d{1,4}$/.test(values[key])) return false;
      }
      const sum = (a, b) =>
        (parseInt(values[a] || 0) || 0) + (parseInt(values[b] || 0) || 0);
      if (sum('t', 'b') > MAX_EXTEND_PX || sum('l', 'r') > MAX_EXTEND_PX) {
        return false;
      }
    }
  }
  return true;
};

/**
 * Whether a document path (already stripped of the /document/ prefix) can
 * leave the documents/ prefix once decoded by the upstream URL parser.
 */
const isSafeDocumentPath = (rawPath, endpoint, folder = 'documents') => {
  if (/#|%23/i.test(rawPath)) return false;
  let decoded;
  try {
    decoded = decodeURIComponent(String(rawPath).split('?')[0]);
  } catch (e) {
    return false;
  }
  if (decoded.split(/[\\/]/).includes('..') || decoded.includes('\0')) {
    return false;
  }
  if (endpoint === undefined) return true;
  // Final check on what fetch() will actually request
  try {
    const prefix = new URL(`${endpoint}/${folder}/`).pathname;
    const target = new URL(`${endpoint}/${folder}/${rawPath}`);
    return target.pathname.startsWith(prefix) && !target.hash;
  } catch (e) {
    return false;
  }
};

const SCRIPT_CAPABLE_TYPES = [
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'text/xml',
  'application/xml',
];

const ATTACHMENT_SANDBOX_CSP =
  "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox";

const attachmentHeaders = (mimeType) => {
  const headers = {
    'Content-Type': mimeType || 'application/octet-stream',
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  };
  if (SCRIPT_CAPABLE_TYPES.includes(mimeType)) {
    headers['Content-Security-Policy'] = ATTACHMENT_SANDBOX_CSP;
  }
  return headers;
};

module.exports = {
  ALLOWED_IMAGE_EXTENSIONS,
  attachmentHeaders,
  isSafeImageFileName,
  isSafeImageSteps,
  s3ImageKey,
  isSafeDocumentPath,
  isAllowedImageUpload,
  sanitizeFileName,
  createFilename,
  getFileUrl,
};
