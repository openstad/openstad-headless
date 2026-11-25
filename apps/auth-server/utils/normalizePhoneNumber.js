/**
 * Canonical form of a submitted phone number (default NL), shared by the
 * phonenumber login and its brute-force limiter. Returns '' when invalid.
 */
module.exports = (value) => {
  if (typeof value !== 'string') return '';

  let phoneNumber = value.replace(/^\+/, '00');
  phoneNumber = phoneNumber.replace(/[\t \-]/g, '');
  phoneNumber = phoneNumber.replace(/^06/, '00316');

  if (!/^[0-9]{7,16}$/.test(phoneNumber)) return '';

  return phoneNumber.replace(/^00316/, '+316');
};
