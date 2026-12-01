import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createServer } from '../src/api/server.js';

describe('REST API Server & HTTP Handling', () => {
  let server;
  let port;

  before(async () => {
    server = createServer();
    await new Promise((resolve) => {
      // Listen on dynamic ephemeral port 0
      server.listen(0, () => {
        port = server.address().port;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  function makeRequest(method, path, body = null) {
    return new Promise((resolve, reject) => {
      const payload = body ? JSON.stringify(body) : null;
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method,
          headers: {
            'Content-Type': 'application/json',
            ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
          },
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            let json = null;
            try {
              json = JSON.parse(data);
            } catch {
              json = data;
            }
            resolve({ statusCode: res.statusCode, headers: res.headers, body: json });
          });
        }
      );

      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
  }

  it('GET /health should return 200 with server status', async () => {
    const res = await makeRequest('GET', '/health');
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, 'ok');
    assert.ok(typeof res.body.uptimeSeconds === 'number');
    assert.ok(res.body.timestamp);
  });

  it('POST /api/context without projectPath should return 400', async () => {
    const res = await makeRequest('POST', '/api/context', {});
    assert.equal(res.statusCode, 400);
    assert.ok(res.body.error.message.includes('"projectPath" is required'));
  });

  it('POST /api/context with valid path should return 200 and context', async () => {
    const res = await makeRequest('POST', '/api/context', {
      projectPath: process.cwd(),
    });
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.context);
    assert.equal(res.body.context.name, 'agent-orchestra');
  });

  it('GET /unknown-route should return 404 with standard error JSON', async () => {
    const res = await makeRequest('GET', '/unknown-route');
    assert.equal(res.statusCode, 404);
    assert.ok(res.body.error);
    assert.equal(res.body.error.statusCode, 404);
  });
});
