// A file left out of the build, or listed twice, changes the application without any error.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { sources } from '../scripts/sources.mjs';

const filesUnder = (folder) => readdirSync(folder, { recursive: true }).map((name) => `${folder}/${name.replaceAll('\\', '/')}`)
  .filter((file) => /\.(js|css)$/.test(file));

test('every ui and worker file is in the build exactly once, and nothing listed is missing', () => {
  const listed = new Set();
  for (const modes of ['dev', 'uat']) {
    for (const [side, files] of Object.entries(sources(modes))) {
      assert.deepEqual(files.filter((file, index) => files.indexOf(file) !== index), [], `${modes} ${side} lists a file twice`);
      for (const file of files) {
        assert.ok(existsSync(file), file + ' is listed but missing');
        listed.add(file);
      }
    }
  }
  const unlisted = [...filesUnder('ui'), ...filesUnder('worker')].filter((file) => !listed.has(file));
  assert.deepEqual(unlisted, []);
});

test('the deployable build takes no development file', () => {
  const files = Object.values(sources('uat')).flat();
  assert.deepEqual(files.filter((file) => /modes-dev|google/.test(file)), []);
});

test('values read while the page loads come before the code that reads them', () => {
  const { ui, worker } = sources('uat');
  const before = (files, first, then) => assert.ok(files.indexOf(first) >= 0 && files.indexOf(first) < files.indexOf(then), `${first} before ${then}`);
  before(ui, 'ui/core/common.js', 'ui/core/state.js');
  before(ui, 'ui/core/state.js', 'ui/core/events.js');
  before(ui, 'ui/core/events.js', 'ui/core/submit.js');
  before(worker, 'worker/core/input.js', 'worker/core/queries.js');
  assert.equal(worker.at(-1), 'worker/index.js');
});
