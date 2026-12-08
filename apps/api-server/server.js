require('dotenv').config();

const {
  createTelemetry,
  setupGracefulShutdown,
} = require('@openstad-headless/lib/telemetry');
const telemetryManager = createTelemetry({
  serviceName: process.env.OTEL_SERVICE_NAME || 'openstad-api-server',
});
telemetryManager.initialize();
setupGracefulShutdown(telemetryManager);

const config = require('config');

require('./src/util/jwt-secret').assertJwtSecret(
  config.auth && config.auth.jwtSecret
);

// Env variable used by npm's `debug` package.
process.env.DEBUG = config.logging;

// Order is relevant.
require('./config/promises');
require('./config/moment');
require('./config/debug');

// Start HTTP server.
const Server = require('./src/Server');
const Cron = require('./src/cron-calendar');

Cron.start();

Server.init();

// Validate external certificates infrastructure on startup
const externalCertificates = require('./src/services/externalCertificates');
externalCertificates.validateInfrastructure().catch((err) => {
  console.error(
    '[external-certificates] Startup validation error:',
    err.message
  );
});

require('./src/services/validateProjectAuthConfig')
  .warnAboutJwtSecretOverrides(require('./src/db'))
  .then(() => Server.start(config.get('express.port')))
  .catch((err) => {
    console.error('[auth-settings] Startup validation failed:', err.message);
    process.exit(1);
  });
