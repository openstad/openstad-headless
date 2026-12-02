const clientAuth = require('../utils/clientAuth');

module.exports = async function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (
    err &&
    err.message &&
    err.message.match(/^No Client ID is set for login/)
  ) {
    return res.status(404).render('errors/404');
  }
  if (err && err.message && err.message.match(/^Error in deserializeUser/)) {
    console.log(
      `[${new Date().toISOString()}][auth] deserialize error: ${err.message}`
    );
    try {
      await clientAuth.destroySession(req);
    } catch (destroyErr) {
      console.error(
        `[${new Date().toISOString()}][auth] session destroy failed: ${destroyErr?.message || destroyErr}`
      );
    }
    let querystring = '?';
    if (req.query.clientId) querystring += `&clientId=${req.query.clientId}`;
    if (req.query.client_id) querystring += `&client_id=${req.query.client_id}`;
    if (req.query.redirectUrl)
      querystring += `&redirectUrl=${encodeURIComponent(
        req.query.redirectUrl
      )}`;
    if (req.query.redirect_uri)
      querystring += `&redirect_uri=${encodeURIComponent(
        req.query.redirect_uri
      )}`;
    if (req.query.token) querystring += `&token=${req.query.token}`;
    if (req.query.access_token)
      querystring += `&access_token=${req.query.access_token}`;
    return res.redirect('/logout' + querystring);
  }
  console.log(
    `[${new Date().toISOString()}][auth] unhandled error: ${req.method} ${req.originalUrl?.substring(0, 80)} clientId=${req.client?.id || 'unknown'} error=${err?.message || err}`
  );
  res.status(500).render('errors/500');
};
