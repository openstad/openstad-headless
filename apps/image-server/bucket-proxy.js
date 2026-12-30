const path = require('path');
const { Readable, pipeline } = require('stream');
const { promisify } = require('util');
const mime = require('mime-types');

const { isSafeDocumentPath, attachmentHeaders } = require('./utils');

const pump = promisify(pipeline);

const bucketFolderHandler = ({
  folder,
  isEnabled,
  getEndpoint,
  cacheControl,
  fetchImpl = fetch,
}) => {
  const folderPrefix = new RegExp(`^/${folder}/`);

  return async function (req, res) {
    if (!isEnabled()) return res.status(404).send('Not found');

    const objectPath = req.path.replace(folderPrefix, '');
    const endpoint = getEndpoint();
    if (!objectPath || !isSafeDocumentPath(objectPath, endpoint, folder)) {
      return res.status(403).send('Forbidden');
    }

    let response;
    try {
      response = await fetchImpl(`${endpoint}/${folder}/${objectPath}`);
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
    res.set({
      ...attachmentHeaders(mimeType),
      ...(cacheControl ? { 'Cache-Control': cacheControl } : {}),
    });
    const contentLength = response.headers.get('content-length');
    const bodyIsDecoded = Boolean(response.headers.get('content-encoding'));
    if (contentLength && !bodyIsDecoded) {
      res.setHeader('Content-Length', contentLength);
    }

    const body = Readable.fromWeb(response.body);
    try {
      await pump(body, res);
    } catch (err) {
      body.destroy();
      console.error(`${folder} stream failed`, err.message);
    }
  };
};

module.exports = { bucketFolderHandler };
