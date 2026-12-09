const db = require('../db');

module.exports = function mapUserData({ map = {}, user = {} }) {
  if (typeof map == 'string') {
    try {
      map = JSON.parse(map);
    } catch (err) {
      console.log(err);
    }
  }

  if (typeof map == 'function') {
    return map(user);
  }

  let result = {
    idpUser: {
      identifier: mapKey('identifier'),
      accesstoken: user.accessToken,
    },
    // projectId: user.projectId,

    lastLogin: new Date(),
    isNotifiedAboutAnonymization: null,
  };

  // role only if mapped
  if (hasOwn(map, 'role') && map.role) {
    result.role = mapKey('role');
  }

  // do mapping
  let keys = [
    'email',
    'nickName',
    'name',
    'phoneNumber',
    'address',
    'postcode',
    'city',
    'twoFactorConfigured',
    'emailNotificationConsent',
    'privacyConsentAt',
    'clientId',
  ];
  for (let key of keys) {
    result[key] = mapKey(key);
  }

  return result;

  function mapKey(key) {
    // only own keys: inherited keys (Object.prototype) must never reach eval
    let propMap = hasOwn(map, key) ? map[key] : undefined;

    if (!propMap) return hasOwn(user, key) ? user[key] : undefined;

    if (typeof propMap == 'string') {
      try {
        // function?
        propMap = eval(propMap);
      } catch (err) {}
    }

    if (typeof propMap == 'function') {
      return propMap(user, key);
    }

    return typeof propMap == 'string' && hasOwn(user, propMap)
      ? user[propMap]
      : undefined;
  }
};

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}
