require('dotenv').config();

const {
  createTelemetry,
  setupGracefulShutdown,
} = require('@openstad-headless/lib/telemetry');
const telemetryManager = createTelemetry({
  serviceName: process.env.OTEL_SERVICE_NAME || 'openstad-image-server',
});
telemetryManager.initialize();
setupGracefulShutdown(telemetryManager);

const express = require('express');
const crypto = require('crypto');
const app = express();
app.disable('x-powered-by');
const imgSteam = require('image-steam');
const multer = require('multer');
const multerS3 = require('multer-s3');
const s3 = require('./s3');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');
const mime = require('mime-types');

const {
  ALLOWED_IMAGE_EXTENSIONS,
  isAllowedImageUpload,
  createFilename,
  sanitizeFileName,
  getFileUrl,
  isSafeImageFileName,
  isSafeImageSteps,
  isSafeDocumentPath,
} = require('./utils');
const {
  HEIC_EXTENSIONS,
  HEIC_TOO_MANY_PIXELS,
  convertHeicToJpeg,
  looksLikeHeicUpload,
  replaceExtension,
} = require('./heic');
const { Readable } = require('node:stream');

const ALLOWED_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS;

/**
 * Detect image MIME type from a fetch Response.
 * Uses extension-based lookup first, falls back to magic-byte detection via file-type.
 * Only returns image types that match the allowed extensions list.
 */
async function detectImageMimeType(response, extension) {
  if (extension) {
    const fromExt = mime.lookup(extension);
    if (fromExt) return fromExt;
  }

  const reader = response.clone().body.getReader();
  const { value } = await reader.read();
  reader.cancel();

  if (!value) {
    const ct = response.headers.get('content-type');
    return ct && ct.startsWith('image/') ? ct : 'application/octet-stream';
  }

  // 4100 bytes is the minimum needed by file-type to detect all supported formats
  // See https://github.com/sindresorhus/file-type?tab=readme-ov-file#samplesize
  const buf = Buffer.from(
    value.buffer,
    value.byteOffset,
    Math.min(value.byteLength, 4100)
  );
  const mod = await import('file-type');
  const detect = mod.fileTypeFromBuffer || mod.default?.fromBuffer;
  const detected = detect ? await detect(buf) : null;

  if (detected && ALLOWED_EXTENSIONS.includes(detected.ext))
    return detected.mime;
  const ct = response.headers.get('content-type');
  return ct && ct.startsWith('image/') ? ct : 'application/octet-stream';
}
const { resolveMaxUploadSizeMb } = require('./max-upload-size');
const fs = require('node:fs');
const os = require('node:os');
const path = require('path');

console.log('S3 enabled:', s3.isEnabled());

// Absolute server-side upload cap (safety net). Defaults to 25 MB and can be
// overridden via the MAX_FILE_UPLOAD_SIZE_MB env var. This is independent of any
// per-widget client-side limit and protects the server from oversized uploads
// that would otherwise stream until a socket timeout and hang without feedback.
const maxFileUploadSizeMB = resolveMaxUploadSizeMb(
  process.env.MAX_FILE_UPLOAD_SIZE_MB
);
const maxFileUploadBytes = maxFileUploadSizeMB * 1024 * 1024;

const getPublicS3BaseUrl = () =>
  process.env.S3_ENDPOINT.replace(
    'https://',
    `https://${process.env.S3_BUCKET}.`
  );

const UNSUPPORTED_IMAGE_TYPE = 'UNSUPPORTED_IMAGE_TYPE';

const unsupportedImageTypeError = (message) => {
  const error = new Error(
    message ||
      `Unsupported image type. Allowed extensions: ${[...ALLOWED_IMAGE_EXTENSIONS, ...HEIC_EXTENSIONS].join(', ')}.`
  );
  error.code = UNSUPPORTED_IMAGE_TYPE;
  error.status = 415;
  return error;
};

const heicConversionFailedError = (cause) =>
  unsupportedImageTypeError(
    cause && cause.code === HEIC_TOO_MANY_PIXELS
      ? `${cause.message} The image was not stored.`
      : 'This file could not be read as a HEIC image and was not stored.'
  );

const swapLastDotUnderscore = (name) => {
  if (!name) return null;
  const match = name.match(/^(.*)([._])([a-z0-9]+)$/i);
  if (!match) return null;
  const sep = match[2] === '.' ? '_' : '.';
  return `${match[1]}${sep}${match[3]}`;
};

/**
 * Name the file is stored under. For a converted HEIC that is the JPEG name, so
 * the stored object carries an extension the image read route allows.
 * file.originalname is deliberately left untouched: the widget matches its local
 * FilePond entry against the name returned in the upload response.
 */
const storedFileName = (file) => file.convertedName || file.originalname;

const readStreamToBuffer = (stream) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let truncated = false;
    stream.on('limit', () => {
      truncated = true;
    });
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () =>
      truncated
        ? reject(heicConversionFailedError())
        : resolve(Buffer.concat(chunks))
    );
  });

/**
 * Storage engine that converts HEIC uploads to JPEG and passes everything else
 * straight through. Only HEIC is buffered in memory; the other formats keep
 * streaming, which matters because the multi upload route accepts 30 files.
 */
const createImageStorage = (baseStorage) => ({
  _handleFile: function (req, file, cb) {
    if (!looksLikeHeicUpload(file.originalname, file.mimetype)) {
      return baseStorage._handleFile(req, file, cb);
    }

    readStreamToBuffer(file.stream)
      .then((buffer) => convertHeicToJpeg(buffer))
      .then((jpeg) => {
        file.convertedName = replaceExtension(file.originalname, 'jpg');
        file.mimetype = 'image/jpeg';
        Object.defineProperty(file, 'stream', {
          configurable: true,
          enumerable: false,
          value: Readable.from(jpeg),
        });
        baseStorage._handleFile(req, file, cb);
      })
      .catch((error) => {
        console.error('HEIC conversion failed', error);
        cb(heicConversionFailedError(error));
      });
  },
  _removeFile: function (req, file, cb) {
    baseStorage._removeFile(req, file, cb);
  },
});

const imageMulterConfig = {
  limits: { fileSize: maxFileUploadBytes },
  onError: function (err, next) {
    console.error(err);
    next(err);
  },
  fileFilter: function (req, file, cb) {
    if (
      !isAllowedImageUpload(file.originalname, file.mimetype) &&
      !looksLikeHeicUpload(file.originalname, file.mimetype)
    ) {
      return cb(unsupportedImageTypeError());
    }

    cb(null, true);
  },
};

if (s3.isEnabled()) {
  try {
    imageMulterConfig.storage = createImageStorage(
      multerS3({
        s3: s3.getClient(),
        bucket: process.env.S3_BUCKET,
        acl: 'public-read',
        metadata: function (req, file, cb) {
          cb(null, {
            fieldName: file.fieldname,
          });
        },
        destination: function (req, file, cb) {
          cb(null, 'images/');
        },
        key: function (req, file, cb) {
          cb(null, 'images/' + createFilename(storedFileName(file)));
        },
      })
    );
  } catch (error) {
    throw new Error(`S3 Multer storage error: ${error.message}`);
  }
} else {
  imageMulterConfig.storage = createImageStorage(
    multer.diskStorage({
      destination: function (req, file, cb) {
        cb(null, process.env.IMAGES_DIR || 'images/');
      },
      filename: function (req, file, cb) {
        cb(null, createFilename(storedFileName(file)));
      },
    })
  );
}

const disableWebpSupport = process.env.DISABLE_WEBP_CONVERSION === 'true';

const imageSteamConfig = {
  storage: {
    defaults: {
      driver: 'fs',
      path: process.env.IMAGES_DIR || 'images/',
      cacheTTS: process.env.CACHE_TTS || 86400 * 14 /* 24 * 14 hrs */,
      cacheOptimizedTTS:
        process.env.CACHE_OPTIMIZED_TTS || 86400 * 14 /*  24 * 14 hrs */,
      cacheArtifacts: process.env.CACHE_ARTIFACTS || true,
    },
  },
  throttle: {
    ccProcessors: process.env.THROTTLE_CC_PROCESSORS || 4,
    ccPrefetchers: process.env.THROTTLE_CC_PREFETCHER || 20,
    ccRequests: process.env.THROTTLE_CC_REQUESTS || 100,
  },
  log: {
    errors: true,
  },
  router: {
    originalSteps: {
      metadata: {
        enabled: 'false',
      },
    },
    hqOriginalSteps: {
      metadata: {
        enabled: 'false',
      },
    },
    supportWebP: !disableWebpSupport,
    hqOriginalMaxPixels: process.env.HQ_ORIGINAL_MAX_PIXELS || 160000, // default value of image-steam is 400 * 400 = 160000 px
  },
  processor: {
    sharp: {
      defaults: {
        // Fix for Samsung S9 JPG's
        failOnError: false,
      },
    },
  },
};

if (s3.isEnabled()) {
  imageSteamConfig.storage.defaults = {
    driver: 'http',
    endpoint: getPublicS3BaseUrl(),
    bucket: '',
  };
  imageSteamConfig.storage.cache = {
    driver: 'fs',
    path: path.join(os.tmpdir(), 'image-steam-cache'),
  };
}

imageMulterConfig.dest = process.env.IMAGES_DIR || 'images/';

const imageUpload = multer(imageMulterConfig);

const argv = require('yargs')
  .usage('Usage: $0 [options] pathToImage')
  .demand(0)
  .options({
    port: {
      alias: 'p',
      describe: 'Port number the service will listen to',
      type: 'number',
      group: 'Image service',
      default: process.env.PORT_API || 9999,
    },
    portImageSteam: {
      alias: 'pis',
      describe: 'Port number the Image server will listen to',
      type: 'number',
      group: 'Image service',
      default: process.env.PORT_IMAGE_SERVER || 13337,
    },
  })
  .help().argv;

/**
 * Instantiate the Image steam server, and proxy it with
 */
const ImageServer = new imgSteam.http.Connect(imageSteamConfig);
const imageHandler = ImageServer.getHandler();

/**
 * Most errors is not found
 * @TODO: requires debugging if other errors are handled by server
 */
ImageServer.on('error', (err) => {
  console.log('ImageServer error:', err);
  // Don't log 404 errors, so we do nothing here.
});

app.use(function (req, res, next) {
  res.header('Access-Control-Allow-Origin', '*');
  res.header(
    'Access-Control-Allow-Methods',
    'GET,PUT,POST,DELETE,OPTIONS,PATCH'
  );
  res.header(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, Content-Length, X-Requested-With, x-http-method-override'
  );
  res.removeHeader('Date');
  next();
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    message: 'Server is healthy',
    timestamp: new Date().toISOString(),
  });
});

app.get('/image/*', rateLimiter(), async function (req, res, next) {
  if (s3.isEnabled()) {
    // remove /image/ from the path
    req.url = req.url.replace(/^\/image\//, '');

    // SSRF mitigation: Validate and sanitize image path
    const safeImageNamePattern = /^[a-zA-Z0-9_\-\.]+$/;

    const stepsIndex = req.url.indexOf('/:/');
    if (stepsIndex !== -1) {
      const fileNameBeforeSteps = req.url.slice(0, stepsIndex);
      const hasExtension = fileNameBeforeSteps.includes('.');
      const extension = hasExtension
        ? fileNameBeforeSteps.split('.').pop().toLowerCase()
        : null;
      if (
        !safeImageNamePattern.test(fileNameBeforeSteps) ||
        (hasExtension && !ALLOWED_EXTENSIONS.includes(extension))
      ) {
        return res.status(400).send('Invalid image filename or path');
      }
      if (!isSafeImageSteps(req.url.slice(stepsIndex + 3))) {
        return res.status(400).send('Invalid image steps');
      }
      req.url = '/images/' + req.url;
      return imageHandler(req, res);
    }

    const unsafePath = req.url;

    // Prevent directory traversal or illegal characters
    const baseName = path.basename(unsafePath); // strips directory components
    const hasExtension = baseName.includes('.');
    const extension = hasExtension
      ? baseName.split('.').pop().toLowerCase()
      : null;
    if (
      baseName !== unsafePath || // directory component detected
      !safeImageNamePattern.test(baseName) || // unsafe chars present
      (hasExtension && !ALLOWED_EXTENSIONS.includes(extension)) // extension present but not allowed
    ) {
      return res.status(400).send('Invalid image filename or path');
    }

    const endpoint = getPublicS3BaseUrl();

    const { pipeline, Readable } = require('stream');
    const { promisify } = require('util');
    const pump = promisify(pipeline);

    try {
      const s3Url = `${endpoint}/images/${baseName}`;
      let response;
      try {
        response = await fetch(s3Url);
      } catch (err) {
        console.error('Upstream fetch failed', err);
        return res.status(502).send('Upstream fetch failed');
      }

      if (!response || !response.ok) {
        const altName = swapLastDotUnderscore(baseName);
        if (altName && altName !== baseName) {
          const altUrl = `${endpoint}/images/${altName}`;
          response = await fetch(altUrl);
        }
      }

      if (!response || !response.ok) {
        return res
          .status(response ? response.status : 502)
          .send('File not found');
      }

      const contentType = await detectImageMimeType(response, extension);
      res.setHeader('Content-Type', contentType);
      const contentLength = response.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      const upstream = response.body ? Readable.fromWeb(response.body) : null;
      if (!upstream) {
        console.error('No upstream body available');
        return res.status(500).send('No upstream body');
      }

      upstream.on('error', (err) => {
        console.error('Upstream stream error', err);
        if (!res.headersSent) res.status(500).end();
        else res.destroy();
      });

      res.on('error', (err) => {
        console.error('Client response error', err);
        upstream.destroy(err);
      });

      res.on('close', () => {
        // client disconnected
        upstream.destroy(new Error('Client disconnected'));
      });

      try {
        await pump(upstream, res);
      } catch (err) {
        console.error('Pipeline failed', err);
        if (!res.headersSent) res.status(500).send('Stream error');
        else res.destroy();
      }
    } catch (err) {
      console.error('Unexpected error', err);
      if (!res.headersSent) res.status(500).send('Internal server error');
      else res.destroy();
    }
  } else {
    req.url = req.url.replace('/image', '');

    const unsafePath = req.url.replace(/^\//, '');
    const stepsIndex = unsafePath.indexOf('/:/');
    const fileNamePart =
      stepsIndex === -1 ? unsafePath : unsafePath.slice(0, stepsIndex);
    const steps = stepsIndex === -1 ? '' : unsafePath.slice(stepsIndex);

    if (/\\|%5c/i.test(req.url)) {
      return res.status(400).send('Invalid image filename or path');
    }

    // Keep the file name inside IMAGES_DIR and refuse unbounded step output
    if (
      !isSafeImageFileName(fileNamePart) ||
      (stepsIndex !== -1 && !isSafeImageSteps(steps.slice(3)))
    ) {
      return res.status(400).send('Invalid image filename or path');
    }

    if (path.basename(fileNamePart) === fileNamePart) {
      const imagesDir = process.env.IMAGES_DIR || 'images/';
      const resolvedPath = path.resolve(imagesDir, fileNamePart);
      if (!fs.existsSync(resolvedPath)) {
        const altName = swapLastDotUnderscore(fileNamePart);
        if (altName) {
          const altPath = path.resolve(imagesDir, altName);
          if (fs.existsSync(altPath)) {
            req.url = `/${altName}${steps}`;
          }
        }
      }
    }

    /**
     * Pass request en response to the imageserver
     */
    imageHandler(req, res);
  }
});

const documentMulterConfig = {
  limits: { fileSize: maxFileUploadBytes },
  onError: function (err, next) {
    console.error(err);
    next(err);
  },
  fileFilter: function (req, file, cb) {
    const allowedTypes = [
      'image/gif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ];

    if (
      file.mimetype &&
      allowedTypes.indexOf(file.mimetype) === -1 &&
      !file.mimetype.startsWith('image/')
    ) {
      req.fileValidationError = 'goes wrong on the mimetype';
      return cb(null, false, new Error('goes wrong on the mimetype'));
    }

    cb(null, true);
  },
};

if (s3.isEnabled()) {
  try {
    documentMulterConfig.storage = multerS3({
      s3: s3.getClient(),
      bucket: process.env.S3_BUCKET,
      acl: 'public-read',
      metadata: function (req, file, cb) {
        cb(null, {
          fieldName: file.fieldname,
        });
      },
      destination: function (req, file, cb) {
        cb(null, 'documents/');
      },
      key: function (req, file, cb) {
        cb(null, 'documents/' + createFilename(file.originalname));
      },
    });
  } catch (error) {
    throw new Error(`S3 Multer storage error: ${error.message}`);
  }
} else {
  documentMulterConfig.storage = multer.diskStorage({
    destination: function (req, file, cb) {
      cb(null, process.env.DOCUMENTS_DIR || 'documents/');
    },
    filename: function (req, file, cb) {
      const uniqueFileName = createFilename(file.originalname);

      cb(null, uniqueFileName);
    },
  });
}

documentMulterConfig.dest = process.env.DOCUMENTS_DIR || 'documents/';
const documentUpload = multer(documentMulterConfig);

function handleFileResponse(filePath, readStream, res) {
  // Content-type is very interesting part that guarantee that
  // Web browser will handle response in an appropriate manner.

  // Get filename
  const filename = filePath.substring(filePath.lastIndexOf('/') + 1);
  const mimeType = mime.lookup(filename);

  res.writeHead(200, {
    'Content-Type': mimeType,
    'Content-Disposition': 'attachment; filename=' + filename,
  });

  readStream.pipe(res);
}

/**
 * Serves CMS (Apostrophe uploadfs) attachments from the S3 bucket, so browsers
 * load them from this domain instead of the bucket's public host.
 * Only objects under attachments/ are reachable.
 */
app.get('/attachments/*', rateLimiter(), async function (req, res) {
  if (!s3.isEnabled()) return res.status(404).send('Not found');

  const objectPath = req.path.replace(/^\/attachments\//, '');
  const endpoint = getPublicS3BaseUrl();
  if (!objectPath || !isSafeDocumentPath(objectPath, endpoint, 'attachments')) {
    return res.status(403).send('Forbidden');
  }

  let response;
  try {
    response = await fetch(`${endpoint}/attachments/${objectPath}`);
  } catch (err) {
    console.error('Upstream fetch failed', err);
    return res.status(502).send('Upstream fetch failed');
  }
  if (!response.ok || !response.body) {
    return res
      .status(response.ok ? 502 : response.status)
      .send('File not found');
  }

  const mimeType = mime.lookup(path.extname(objectPath));
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  // fetch() decodes gzip (uploadfs stores SVGs gzipped), so the upstream length
  // only matches the body when the object is not encoded.
  const contentLength = response.headers.get('content-length');
  if (contentLength && !response.headers.get('content-encoding')) {
    res.setHeader('Content-Length', contentLength);
  }
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Uploaded SVGs are served inline from this domain: never let them run scripts.
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox"
  );

  const { Readable, pipeline } = require('stream');
  pipeline(Readable.fromWeb(response.body), res, (err) => {
    if (err) console.error('Attachment stream failed', err.message);
  });
});

app.get('/document/*', rateLimiter(), async function (req, res, next) {
  if (s3.isEnabled()) {
    // remove /document/ from the path
    req.url = req.url.replace(/^\/document\//, '');

    // Prevent path traversal attacks in S3 requests
    const sanitizedPath = path.posix
      .normalize(req.url)
      .replace(/^(\.\.(\/|\\|$))+/, '')
      .replace(/^\/+/, '');
    if (
      sanitizedPath.includes('..') ||
      !isSafeDocumentPath(sanitizedPath, getPublicS3BaseUrl())
    ) {
      return res.status(403).send('Forbidden');
    }
    const extension = sanitizedPath.split('.').pop().toLowerCase();
    // get mime type for extension
    const mimeType = mime.lookup(extension);

    const endpoint = getPublicS3BaseUrl();

    const { pipeline, Readable } = require('stream');
    const { promisify } = require('util');
    const pump = promisify(pipeline);

    try {
      const s3Url = `${endpoint}/documents/${sanitizedPath}`;
      let response;
      try {
        response = await fetch(s3Url);
      } catch (err) {
        console.error('Upstream fetch failed', err);
        return res.status(502).send('Upstream fetch failed');
      }

      if (!response || !response.ok) {
        const altName = swapLastDotUnderscore(sanitizedPath);
        if (altName && altName !== sanitizedPath) {
          const altUrl = `${endpoint}/documents/${altName}`;
          response = await fetch(altUrl);
        }
      }

      if (!response || !response.ok) {
        return res
          .status(response ? response.status : 502)
          .send('File not found');
      }

      res.setHeader('Content-Type', mimeType || 'application/octet-stream');
      const contentLength = response.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      // Use basename to ensure only filename is used in Content-Disposition
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="' + path.basename(sanitizedPath) + '"'
      );

      const upstream = response.body ? Readable.fromWeb(response.body) : null;
      if (!upstream) {
        console.error('No upstream body available');
        return res.status(500).send('No upstream body');
      }

      // Protect against upstream stream errors
      upstream.on('error', (err) => {
        console.error('Upstream stream error', err);
        if (!res.headersSent) return res.status(500).end();
        res.destroy();
      });

      // If the client connection errors or closes, destroy the upstream
      res.on('error', (err) => {
        console.error('Client response error', err);
        upstream.destroy(err);
      });
      res.on('close', () => {
        upstream.destroy(new Error('Client disconnected'));
      });

      try {
        await pump(upstream, res);
      } catch (err) {
        console.error('Pipeline failed', err);
        if (!res.headersSent) return res.status(500).send('Stream error');
        res.destroy();
      }

      return;
    } catch (err) {
      console.error('Unexpected error while streaming from S3', err);
      if (!res.headersSent)
        return res.status(500).send('Internal server error');
      res.destroy();
    }
  }

  const documentsDir = path.resolve('documents/');

  const requestedPath = req.path.replace(/^\/document\//, '');

  let resolvedPath = path.resolve(documentsDir, requestedPath);

  if (!resolvedPath.startsWith(documentsDir)) {
    return res.status(403).send('Forbidden');
  }

  if (!fs.existsSync(resolvedPath)) {
    const baseName = path.basename(requestedPath);
    const altName = swapLastDotUnderscore(baseName);
    if (altName) {
      const altResolved = path.resolve(documentsDir, altName);
      if (altResolved.startsWith(documentsDir) && fs.existsSync(altResolved)) {
        resolvedPath = altResolved;
      }
    }
  }

  res.download(resolvedPath);
});

app.use((req, res, next) => {
  // Check that a token is provided
  if (!req.headers['image-token']) {
    return res.status(401).send('Unauthorized');
  }

  const token = req.headers['image-token'];
  const secret = process.env.IMAGE_VERIFICATION_TOKEN;

  // Check that the token is correct
  const actual = crypto.createHash('sha256').update(token).digest();
  const expected = crypto.createHash('sha256').update(secret).digest();
  if (!crypto.timingSafeEqual(actual, expected)) {
    return res.status(401).send('Unauthorized');
  }

  next();
});

/**
 *  The url for creating one Image
 */
app.post('/image', imageUpload.single('image'), (req, res, next) => {
  const url = getFileUrl(req.file, 'image');

  let protocol = '';

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    protocol = process.env.FORCE_HTTP ? 'http://' : 'https://';
  }

  res.json({
    name: sanitizeFileName(req.file.originalname),
    url: protocol + url,
  });
});

app.post('/images', imageUpload.array('image', 30), (req, res, next) => {
  res.json(
    req.files.map((file) => {
      const url = getFileUrl(file, 'image');

      let protocol = '';

      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        protocol = process.env.FORCE_HTTP ? 'http://' : 'https://';
      }

      return {
        name: sanitizeFileName(file.originalname),
        url: protocol + url,
      };
    })
  );
});

/**
 *  The url for creating one Document
 */
app.post('/document', documentUpload.single('document'), (req, res, next) => {
  const url = getFileUrl(req.file, 'document');

  let protocol = '';

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    protocol = process.env.FORCE_HTTP ? 'http://' : 'https://';
  }

  res.json({
    name: sanitizeFileName(req.file.originalname),
    url: protocol + url,
    size: req.file.size,
    mimeType: req.file.mimetype,
  });
});

app.post(
  '/documents',
  documentUpload.array('document', 30),
  (req, res, next) => {
    res.json(
      req.files.map((file) => {
        const url = getFileUrl(file, 'document');

        let protocol = '';

        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          protocol = process.env.FORCE_HTTP ? 'http://' : 'https://';
        }

        return {
          name: sanitizeFileName(file.originalname),
          url: protocol + url,
          size: file.size,
          mimeType: file.mimetype,
        };
      })
    );
  }
);

app.use(function (err, req, res, next) {
  // Multer rejects oversized uploads with a LIMIT_FILE_SIZE error. Map it to a
  // clear HTTP 413 instead of a generic 500 so the upload fails fast with a
  // readable message rather than hanging.
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    const maxMB = Math.round(maxFileUploadBytes / (1024 * 1024));
    return res.status(413).json({
      error: `File too large. The maximum upload size is ${maxMB} MB.`,
    });
  }

  if (err && err.code === UNSUPPORTED_IMAGE_TYPE) {
    return res.status(415).json({ error: err.message });
  }

  const status = err.status ? err.status : 500;
  console.error(err);
  // if (!res.headerSent) {
  //   res.setHeader('Content-Type', 'application/json');
  // }

  res.status(status).json({
    error: err.message,
  });
});

app.listen(argv.port, function () {
  console.log('Application listen on port %d...', argv.port);
});
