const http = require('node:http');
const { createApp } = require('../src/app');

async function startTestServer(options) {
  const app = createApp({
    ...options,
    secret: options.secret || 'test-secret-that-is-long-enough',
    playerIdFactory: options.playerIdFactory || (() => 'test-player'),
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    async request(path, { method = 'GET', cookie, body } = {}) {
      const headers = {};
      if (cookie) headers.cookie = cookie;
      if (body !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      let parsed;
      try { parsed = JSON.parse(text); } catch { parsed = text; }
      const setCookie = response.headers.get('set-cookie');
      const returnedCookie = cookie || (setCookie ? setCookie.split(';')[0] : undefined);
      return { status: response.status, body: parsed, cookie: returnedCookie };
    },
    setDate(date) { options.getDate = () => date; },
    close() { return new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve())); },
  };
}

module.exports = { startTestServer };
