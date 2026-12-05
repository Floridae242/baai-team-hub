// How pages and data reach the browser: versioned caching and compression on the server that is deployed.
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { createServer } from '../server.mjs';
import worker from '../dist/server/index.js';
import { testDB } from './support/db.mjs';

const get = (path, headers = {}) => worker.fetch(new Request('https://hub.example.test' + path, { headers }), {});

test('page assets are addressed by build and only that address is cached for good', async () => {
  const html = await (await get('/')).text();
  assert.equal((await get('/')).headers.get('cache-control'), 'no-store');
  for (const name of ['team-hub.js', 'team-hub.css']) {
    assert.ok(html.includes(`/assets/${name}?v=${worker.version}`), name);
    assert.equal((await get(`/assets/${name}?v=${worker.version}`)).headers.get('cache-control'), 'public, max-age=31536000, immutable');
    // An older page asking after a new release must not pin the new file to the old address.
    for (const stale of ['', '?v=000000000000']) assert.equal((await get(`/assets/${name}${stale}`)).headers.get('cache-control'), 'no-store');
  }
  const script = await (await get('/assets/team-hub.js')).text();
  // The React pages are asked for by the shell, by the same build.
  assert.ok(script.includes(`/assets/team-hub-react.js?v=${worker.version}`));
  assert.equal((await get(`/assets/team-hub-react.js?v=${worker.version}`)).headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal((await get('/assets/team-hub-react.js')).headers.get('cache-control'), 'no-store');
  const react = await (await get('/assets/team-hub-react.js')).text();
  assert.doesNotMatch(react, /process\.env|react-dom\.development/);
  const style = await (await get('/assets/team-hub.css')).text();
  for (const text of [html, script, style, react]) {
    const unversioned = text.match(/\/assets\/baai\/pixel\/[^'"`()\s]+?\.(?:png|webp|apng)(?!\?v=)/g);
    assert.equal(unversioned, null);
  }
  const image = '/assets/baai/pixel/brand/favicon.png';
  assert.equal((await get(`${image}?v=${worker.version}`)).headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal((await get(image)).headers.get('cache-control'), 'public, max-age=86400');
  const bytes = async () => Buffer.from(await (await get(image)).arrayBuffer());
  assert.deepEqual(await bytes(), await bytes());
});

test('the deployed server compresses text for browsers that accept it', async (t) => {
  const DB = await testDB(t);
  const server = createServer({ BAAI_PUBLIC_ORIGIN: 'http://localhost:8080', DATABASE_URL: 'postgres://u@db.example.test/hub' }, { database: DB });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const raw = (path, encoding) => new Promise((resolve, reject) => {
    http.get({ port: server.address().port, path, headers: encoding ? { 'Accept-Encoding': encoding } : {} }, (res) => {
      const parts = [];
      res.on('data', (part) => parts.push(part)).on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
    }).on('error', reject);
  });
  const path = `/assets/team-hub.js?v=${worker.version}`;
  const plain = await raw(path);
  assert.equal(plain.headers['content-encoding'], undefined);
  for (const [accept, encoding, open] of [['gzip, deflate, br', 'br', brotliDecompressSync], ['gzip', 'gzip', gunzipSync], ['br;q=0, gzip', 'gzip', gunzipSync]]) {
    for (let again = 0; again < 2; again++) {
      const packed = await raw(path, accept);
      assert.equal(packed.headers['content-encoding'], encoding, accept);
      assert.match(packed.headers.vary, /Accept-Encoding/);
      assert.ok(packed.body.length < plain.body.length / 3);
      assert.deepEqual(open(packed.body), plain.body);
    }
  }
  // Unversioned and other addresses are never served from the compressed copy of the current build.
  assert.equal(gunzipSync((await raw('/assets/team-hub.js', 'gzip')).body).length, plain.body.length);
  assert.equal((await raw('/assets/baai/pixel/brand/favicon.png', 'gzip')).headers['content-encoding'], undefined);
});
