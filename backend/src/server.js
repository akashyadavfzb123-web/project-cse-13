import { env, getMissingEnv } from './config/env.js';

const missing = getMissingEnv();
if (missing.length > 0) {
  console.error(
    `Cannot start: missing required environment variables: ${missing.join(', ')}. ` +
      'Copy backend/.env.example to backend/.env and fill them.',
  );
  process.exit(1);
}

// Import the app after the env check so a missing value gives a clear message.
const { default: app } = await import('./app.js');

const host =
  process.env.HOST || (env.nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1');

const server = app.listen(env.port, host, () => {
  console.log(`CampusDrive API listening on http://${host}:${env.port}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}. Closing the server.`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
