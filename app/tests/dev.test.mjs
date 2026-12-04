import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createPglite } from '../db/adapter.mjs';
import { migrate } from '../db/migrate.mjs';
import { createDemoServer } from '../scripts/dev.mjs';

function folder(t) {
  const root = mkdtempSync(join(tmpdir(), 'baai-dev-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return join(root, 'demo-pg');
}
// Closes whatever is still listening, so a failed assertion cannot leave the run hanging.
const start = async (t, server) => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { if (server.listening) server.close(); });
};
const stop = (server) => new Promise((resolve) => server.close(resolve));

test('a demo database cannot be opened twice, and is free again after close', async (t) => {
  const path = folder(t);
  const first = await createDemoServer(path);
  await start(t, first);
  await assert.rejects(createDemoServer(path), /already open/);
  await stop(first);
  const second = await createDemoServer(path);
  await start(t, second);
  assert.equal((await fetch(`http://127.0.0.1:${second.address().port}/api/health`)).status, 200);
  await stop(second);
});

test('a database that holds other accounts is refused as a demo database', async (t) => {
  const path = folder(t);
  const db = await createPglite({ dataDir: path });
  await migrate(db);
  await db.prepare("INSERT INTO users VALUES ('real','entra:real','Real')").bind().run();
  await db.close();
  await assert.rejects(createDemoServer(path), /BAAI_DEMO_DB/);
});
