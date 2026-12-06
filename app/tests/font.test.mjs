import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../dist-uat/server/index.js';

const get = (path) => worker.fetch(new Request('https://team.example.test' + path), {});

test('ships no font file, so no font licence travels with the build', async () => {
  const response = await get('/assets/baai/pixel/fonts/fc-rainbow.otf');
  assert.notEqual(response.status, 200);
  const css = await (await get('/assets/team-hub.css')).text();
  assert.doesNotMatch(css, /@font-face|FC Rainbow|\.otf|\.ttf|\.woff/);
});

test('the stylesheet uses Thai fonts already on the reader\'s machine', async () => {
  const css = await (await get('/assets/team-hub.css')).text();
  assert.match(css, /font-family: "IBM Plex Sans Thai", "Noto Sans Thai", "Leelawadee UI", Thonburi, system-ui, sans-serif/);
});
