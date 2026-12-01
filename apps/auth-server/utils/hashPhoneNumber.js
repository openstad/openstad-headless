const crypto = require('crypto');

const getSalt = () => process.env.PHONE_HASH_SALT || '';

// Same hash as users.hashedPhoneNumber
module.exports = (phoneNumber) =>
  crypto
    .createHash('sha256')
    .update(phoneNumber + getSalt())
    .digest('hex');
