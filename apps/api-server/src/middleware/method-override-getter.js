const log = require('debug')('app:http');

module.exports = function methodOverrideGetter(req) {
  const method =
    req.get('X-HTTP-Method') ||
    req.get('X-HTTP-Method-Override') ||
    req.get('X-Method-Override');
  if (method) log('method override: ' + method);
  return method;
};
