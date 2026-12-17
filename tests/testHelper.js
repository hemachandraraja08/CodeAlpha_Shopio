const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createApp } = require('../src/app');
const { closeDb } = require('../src/db/connection');

function createTestContext() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopio-test-'));
  const dbPath = path.join(tempDir, 'test.db');
  const adminPassword = `TestAdmin!${crypto.randomBytes(4).toString('hex')}`;

  const config = {
    nodeEnv: 'test',
    isProduction: false,
    port: 0,
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    dbPath,
    adminSeed: {
      name: 'Test Admin',
      email: 'admin@shopio.test',
      password: adminPassword,
    },
  };

  const app = createApp(config);

  return {
    app,
    config,
    adminPassword,
    tempDir,
    async start() {
      return new Promise((resolve) => {
        const server = app.listen(0, '127.0.0.1', () => {
          const { port } = server.address();
          resolve({
            server,
            baseUrl: `http://127.0.0.1:${port}`,
          });
        });
      });
    },
    async cleanup(server) {
      if (app.locals.sessionStore) {
        app.locals.sessionStore.close();
      }
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      closeDb();
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

/**
 * Simple cookie-aware HTTP JSON client for integration testing.
 */
function createHttpClient(baseUrl) {
  let cookieHeader = '';

  async function request(urlPath, { method = 'GET', body } = {}) {
    const headers = { Accept: 'application/json' };
    if (cookieHeader) headers.Cookie = cookieHeader;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (setCookie.length > 0) {
      cookieHeader = setCookie.map((c) => c.split(';')[0]).join('; ');
    }

    const data = await res.json();
    return { status: res.status, data };
  }

  return { request };
}

module.exports = { createTestContext, createHttpClient };

