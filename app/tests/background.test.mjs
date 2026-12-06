import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../dist-uat/server/index.js';

const get = (path) => worker.fetch(new Request('https://team.example.test' + path), {});

for (const name of ['aar-desktop', 'ctc-desktop', 'ndp-desktop', 'login-desktop', 'login-mobile']) {
  test(`serves the ${name} background`, async () => {
    const response = await get(`/assets/baai/pixel/backgrounds/${name}.webp`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'image/webp');
  });
}
