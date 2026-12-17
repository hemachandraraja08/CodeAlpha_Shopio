const path = require('node:path');
const dotenv = require('dotenv');

// Load variables from .env into process.env (if .env exists)
dotenv.config({ quiet: true });

function requireEnv(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) {
    throw new Error(
      `Missing required environment variable "${name}". Copy .env.example to .env and set ${name}.`
    );
  }
  return String(value).trim();
}

function getEnvConfig() {
  const nodeEnv = (process.env.NODE_ENV || 'development').trim();
  const port = Number.parseInt(process.env.PORT || '3000', 10);

  if (Number.isNaN(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value "${process.env.PORT}". Must be between 1 and 65535.`);
  }

  const sessionSecret = requireEnv('SESSION_SECRET');
  if (sessionSecret.length < 16) {
    throw new Error('SESSION_SECRET must be at least 16 characters long.');
  }

  const dbPathRaw = (process.env.DB_PATH || './data/shopio.db').trim();
  const dbPath = dbPathRaw === ':memory:' ? ':memory:' : path.resolve(process.cwd(), dbPathRaw);

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port,
    sessionSecret,
    dbPath,
    adminSeed: {
      name: (process.env.ADMIN_NAME || 'Shopio Admin').trim(),
      email: process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL.trim().toLowerCase() : null,
      password: process.env.ADMIN_PASSWORD ? process.env.ADMIN_PASSWORD.trim() : null,
    },
  };
}

module.exports = { getEnvConfig };

