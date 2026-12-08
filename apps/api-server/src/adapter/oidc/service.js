const mapUserData = require('../../util/map-user-data');

let service = {};

service.fetchUserData = async function fetchUserData({
  authConfig,
  accessToken,
}) {
  let url = authConfig.serverUrl + authConfig.serverUserInfoPath;
  url = url.replace(/\[\[clientId\]\]/, authConfig.clientId);

  try {
    let response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      console.log(response);
      throw new Error('Fetch failed');
    }

    let userData = await response.json();

    let mappedUserData = mapUserData({
      map: authConfig.userMapping,
      user: { ...userData, accessToken },
    });
    mappedUserData.idpUser.provider = authConfig.provider;
    return mappedUserData;
  } catch (err) {
    console.log(err);
    throw new Error('Cannot connect to auth server');
  }
};

// Claims that name the client an access token was issued to
const audienceOf = (claims) =>
  [claims.azp, claims.client_id, claims.aud].flat().filter(Boolean).map(String);

/**
 * connect-user trusts a bare access token, so it must have been issued to this
 * client. Only a jwt access token carries that claim (the IdP validates the token
 * itself on the userinfo call). Opaque tokens can only be accepted when the
 * provider config opts in with allowUnboundAccessTokens, because the IdP might
 * accept tokens issued to other clients.
 */
service.isTokenBoundToClient = function isTokenBoundToClient({
  authConfig,
  accessToken,
}) {
  if (authConfig.allowUnboundAccessTokens === true) return true;
  if (!authConfig.clientId) return false;

  const parts = String(accessToken || '').split('.');
  if (parts.length !== 3) return false;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    return audienceOf(claims).includes(String(authConfig.clientId));
  } catch (err) {
    return false;
  }
};

module.exports = service;
