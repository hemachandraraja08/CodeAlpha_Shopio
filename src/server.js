const { getEnvConfig } = require('./config/env');
const { createApp } = require('./app');
const { closeDb } = require('./db/connection');

const config = getEnvConfig();
const app = createApp(config);

const server = app.listen(config.port, () => {
  console.log(`Shopio server running at http://localhost:${config.port} (${config.nodeEnv})`);
});

function shutdown() {
  if (app.locals.sessionStore) {
    app.locals.sessionStore.close();
  }
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

