import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { server } from '../server.mjs';

function listen() {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function get(port, urlPath) {
  return new Promise((resolve, reject) => {
    http.get({ hostname: '127.0.0.1', port, path: urlPath }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8'), type: res.headers['content-type'] });
      });
    }).on('error', reject);
  });
}

describe('static server', () => {
  let port;

  before(async () => {
    port = await listen();
  });

  after(() => {
    server.close();
  });

  it('serves the Chinese app shell', async () => {
    const res = await get(port, '/');
    assert.equal(res.status, 200);
    assert.match(res.body, /发条花园/);
    assert.match(res.type, /text\/html/);
  });

  it('serves ES modules and rejects path escape', async () => {
    const js = await get(port, '/js/kinematics.js');
    assert.equal(js.status, 200);
    assert.match(js.type, /javascript/);
    const escaped = await get(port, '/%2e%2e/%2e%2e/package.json');
    assert.ok(escaped.status === 403 || escaped.status === 404);
    assert.doesNotMatch(escaped.body, /"name": "clockwork-garden"/);
  });
});
