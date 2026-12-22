const { randomBytes } = require('crypto');

// 128-bit hex token from the OS CSPRNG (replaces hat, which uses Math.random)
module.exports = () => randomBytes(16).toString('hex');
