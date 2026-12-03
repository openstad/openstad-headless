// Public base URL for uploaded files (normally the image server), so browsers
// load attachments from our own domain instead of the S3 bucket's public host.
// Apostrophe appends /attachments/... to it.
const cdnUrl = (process.env.APOS_S3_CDN_URL || '').replace(/\/+$/, '');

module.exports = {
  options: cdnUrl ? { uploadfs: { cdn: { url: cdnUrl } } } : {},
};
