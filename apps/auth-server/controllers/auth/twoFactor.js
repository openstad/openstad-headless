const twofactor = require('node-2fa');
const QRCode = require('qrcode');
const clientAuth = require('../../utils/clientAuth');
const sanitize = require('../../utils/sanitize');
const { logAuthEvent } = require('../../middleware/auditLog');

const twoFactorBaseUrl = '/auth/two-factor';

function isEncoded(uri) {
  uri = uri || '';

  return uri !== decodeURIComponent(uri);
}

const formatRedirectUrl = (url, req) => {
  let redirectUrl = req.redirectUri ? req.redirectUri : req.client.redirectUrl;

  if (!redirectUrl) return `${url}?clientId=${req.client.clientId}`;

  // check if url is encoded otherwise encode
  redirectUrl = isEncoded(redirectUrl)
    ? redirectUrl
    : encodeURIComponent(redirectUrl);

  return `${url}?clientId=${req.client.clientId}&redirect_uri=${redirectUrl}`;
};

exports.index = (req, res, next) => {
  const config = req.client.config ? req.client.config : {};
  const configTwoFactor = config && config.twoFactor ? config.twoFactor : {};

  // in case user hasn't configured 2FA yet, redirect them to the configuration screen
  if (!req.user.twoFactorConfigured) {
    return res.redirect(
      formatRedirectUrl(`${twoFactorBaseUrl}/configure`, req)
    );
  }

  res.render('auth/two-factor/authenticate', {
    client: sanitize.client(req.client),
    clientId: sanitize.plainText(req.client.clientId),
    postUrl: twoFactorBaseUrl,
    info: sanitize.safeTags(configTwoFactor.info),
    description: sanitize.safeTags(configTwoFactor.description),
    title: sanitize.safeTags(configTwoFactor.title),
    buttonText: sanitize.plainText(configTwoFactor.buttonText),
    redirectUrl: req.redirectUri ? encodeURIComponent(req.redirectUri) : '',
  });
};

/**
 * Handle post of 2FA auth
 *
 * @param req
 * @param res
 * @param next
 */
exports.post = async (req, res, next) => {
  // verifyToken throws on a missing secret or a non-string token (e.g. an array)
  const secret = req.user.twoFactorToken;
  const token = req.body.twoFactorToken;
  let verified = null;
  if (typeof secret === 'string' && secret && typeof token === 'string') {
    try {
      verified = twofactor.verifyToken(secret, token, 1);
    } catch (e) {
      verified = null;
    }
  }

  if (verified) {
    // A correct code clears the failure budget of this user
    if (req.twoFactorLimiter) req.twoFactorLimiter.resetKey(req.twoFactorKey);
    try {
      clientAuth.setClientAuth(req.session, req.client, {
        twoFactorValid: true,
      });
      req.currentClientAuth = clientAuth.getClientAuth(req.session, req.client);
      await clientAuth.saveSession(req.session);
    } catch (e) {
      return next(e);
    }

    const redirectUrl = req.redirectUri
      ? encodeURIComponent(req.redirectUri)
      : req.client.redirectUrl;
    if (!redirectUrl)
      return next(
        new Error(
          'No redirect_uri provided and no default redirectUrl configured for this client'
        )
      );
    const authorizeUrl = `/dialog/authorize?redirect_uri=${redirectUrl}&response_type=code&client_id=${req.client.clientId}&scope=offline`;

    res.redirect(authorizeUrl);
  } else {
    logAuthEvent(req, '2fa_failed', {});
    console.log('Two factor validation failed');
    req.flash('error', {
      msg: 'Two factor validatie is niet gelukt, probeer het nogmaals.',
    });
    res.redirect(req.header('Referer') || formatRedirectUrl(`/login`, req));
  }
};

/**
 * First time configuration is only allowed first time when no Two factor token is present
 * After this re-configuring 2factor can only happen after being logged in with 2 factor.
 *
 * @param req
 * @param res
 * @param next
 */
exports.configure = async (req, res, next) => {
  if (req.user.twoFactorConfigured) {
    return next(new Error('Not allowed to configure two factor token again.'));
  } else {
    const config = req.client.config ? req.client.config : {};
    const configTwoFactor =
      config && config.configureTwoFactor ? config.configureTwoFactor : {};

    let twoFactorSecret = req.user.twoFactorToken;

    const issuer = process.env.ENVIRONMENT_NAME
      ? process.env.ENVIRONMENT_NAME
      : 'Openstad';
    // take email, since this is always present, make sure @ char doesn't cause issues in some cases
    const accountName = req.user.email ? req.user.email : req.user.name;

    if (!twoFactorSecret) {
      /**
       * Get Two factor object:
       * @type {{secret: string, uri: string, qr: string}}
       */
      const twoFactor = twofactor.generateSecret({
        name: issuer,
        account: accountName,
      });

      try {
        await req.user.update({ twoFactorToken: twoFactor.secret });
      } catch (e) {
        next(e);
      }

      twoFactorSecret = twoFactor.secret;
    }

    const otpAuthUrl = `otpauth://totp/${encodeURIComponent(
      issuer
    )}:%20${encodeURIComponent(
      accountName
    )}?secret=${twoFactorSecret}&issuer=${encodeURIComponent(issuer)}`;

    const qrCode = await QRCode.toDataURL(otpAuthUrl);

    res.render('auth/two-factor/configure', {
      postUrl: twoFactorBaseUrl + '/configure',
      twoFactorQrSrc: qrCode,
      twoFactorSecret: sanitize.plainText(String(twoFactorSecret || '')),
      clientId: sanitize.plainText(req.client.clientId),
      info: sanitize.plainText(configTwoFactor.info),
      description: sanitize.plainText(configTwoFactor.description),
      title: sanitize.plainText(configTwoFactor.title),
      buttonText: sanitize.plainText(configTwoFactor.buttonText),
      redirectUrl: req.redirectUri ? encodeURIComponent(req.redirectUri) : '',
    });
  }
};

exports.configurePost = async (req, res, next) => {
  if (req.user.twoFactorConfigured) {
    return next(new Error('Not allowed to configure two factor token again.'));
  } else {
    const redirectToTwoFactor = formatRedirectUrl(twoFactorBaseUrl, req);

    req.user
      .update({ twoFactorConfigured: true })
      .then(() => {
        logAuthEvent(req, '2fa_configured', {});
        req.flash('success', { msg: 'Two factor authentication configured!' });
        res.redirect(redirectToTwoFactor);
      })
      .catch((err) => {
        next(err);
      });
  }
};
