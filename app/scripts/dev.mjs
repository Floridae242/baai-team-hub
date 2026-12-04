import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createPglite } from '../db/adapter.mjs';
import { assertNoDemoData, migrate } from '../db/migrate.mjs';
import { BAAI, demoRoles, seedDemo, seedDemoCommunity, seedKnowledge } from './seed.mjs';
import worker from '../dist/server/index.js';

const running = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
};

// PGlite is damaged when two processes open one folder, so a lock file holds the owner's process id.
function lockDemo(path) {
  const lock = path + '.lock';
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (running(Number(readFileSync(lock, 'utf8')))) {
      throw new Error('This database is already open. Stop the other dev server first, or delete ' + lock);
    }
    writeFileSync(lock, String(process.pid));
  }
  return () => rmSync(lock, { force: true });
}

// Refuses a database that holds accounts the demo did not create.
async function checkExistingDemo(db) {
  const { found } = await db.prepare("SELECT to_regclass('users') IS NOT NULL AS found").bind().first();
  if (!found || !await db.prepare('SELECT 1 FROM users LIMIT 1').bind().first()) return;
  if (!await db.prepare('SELECT 1 FROM users WHERE id=? AND identity_subject=?').bind(demoRoles.admin, demoRoles.admin).first()) {
    throw new Error('BAAI_DEMO_DB must point to a new folder or an existing demo database.');
  }
}

// Real Google sign-in on this machine. The first admin comes from the environment, never from source.
function localAdminSubject(value) {
  const email = value?.trim().toLowerCase();
  if (!email || !email.includes('@')) throw new Error('Set BAAI_LOCAL_ADMIN_EMAIL to your Google account email.');
  return 'google:' + email;
}

async function addLocalAdmin(db, value, name) {
  const subject = localAdminSubject(value);
  const displayName = name?.trim().slice(0, 100) || subject.slice('google:'.length).split('@')[0];
  await db.prepare('INSERT INTO users(id,identity_subject,display_name) VALUES(?,?,?) ON CONFLICT(identity_subject) DO NOTHING')
    .bind(randomUUID(), subject, displayName).run();
  await db.prepare(`INSERT INTO memberships(team_id,user_id,role,active)
    SELECT ?,id,'admin',1 FROM users WHERE identity_subject=?
    ON CONFLICT(team_id,user_id) DO UPDATE SET role='admin',active=1`).bind(BAAI, subject).run();
}

function googleEnvironment(source, port) {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_HOSTED_DOMAIN, BAAI_SESSION_SECRET } = source;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) throw new Error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
  return {
    BAAI_AUTH_MODE: 'google', GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_HOSTED_DOMAIN,
    BAAI_PUBLIC_ORIGIN: 'http://localhost:' + port,
    // Without a configured secret, sessions end when the server restarts.
    BAAI_SESSION_SECRET: BAAI_SESSION_SECRET || randomBytes(32).toString('base64url'),
  };
}

// A team with the four role accounts and no content: what a new UAT database looks like after members are added.
async function addTestMembers(db) {
  const people = { member: ['สมาชิกทดสอบ', 'member'], colleague: ['สมาชิกทดสอบสอง', 'member'], lead: ['หัวหน้าทดสอบ', 'lead'], admin: ['ผู้ดูแลทดสอบ', 'admin'] };
  for (const [key, [name, role]] of Object.entries(people)) {
    await db.prepare('INSERT INTO users(id,identity_subject,display_name) VALUES(?,?,?)').bind(demoRoles[key], demoRoles[key], name).run();
    await db.prepare('INSERT INTO memberships(team_id,user_id,role,active) VALUES(?,?,?,1)').bind(BAAI, demoRoles[key], role).run();
  }
}

async function openDemo(path, google, empty, fresh) {
  const dataDir = path === ':memory:' ? undefined : path;
  const unlock = dataDir ? lockDemo(dataDir) : () => {};
  let DB;
  const close = async () => {
    await DB?.close();
    unlock();
  };
  try {
    DB = await createPglite({ dataDir });
    // A fresh system gets the tables and its admin, with no sample content.
    if (fresh) {
      await assertNoDemoData(DB);
      await migrate(DB);
      await addLocalAdmin(DB, google.BAAI_LOCAL_ADMIN_EMAIL, google.BAAI_LOCAL_ADMIN_NAME);
      return { DB, close };
    }
    await checkExistingDemo(DB);
    await migrate(DB);
    if (empty) {
      await addTestMembers(DB);
      return { DB, close };
    }
    await seedDemo(DB);
    await seedDemoCommunity(DB);
    await seedKnowledge(DB);
    if (google) await addLocalAdmin(DB, google.BAAI_LOCAL_ADMIN_EMAIL);
  } catch (error) {
    await close();
    throw error;
  }
  return { DB, close };
}

// `empty` is for tests only: no sample content, and the app runs without its demo mode, as a deployment does.
// `fresh` is a real start on this machine: Google sign-in, no sample content, and any account that signs in joins as a member.
export async function createDemoServer(path, { google, empty = false, fresh = false, uploads } = {}) {
  if (fresh && !google) throw new Error('A fresh system signs in with Google; set BAAI_AUTH_MODE=google.');
  if (fresh) localAdminSubject(google.BAAI_LOCAL_ADMIN_EMAIL);
  const openSignUp = fresh ? { LOCAL_OPEN_SIGNUP: true } : {};
  if (empty && path !== ':memory:') throw new Error('An empty test team lives in memory only.');
  const { DB, close } = await openDemo(path, google, empty, fresh);
  let googleEnv;
  const server = http.createServer(async (req, res) => {
    try {
      const origin = 'http://127.0.0.1:' + server.address().port;
      if (!['127.0.0.1:' + server.address().port, 'localhost:' + server.address().port].includes(req.headers.host)) {
        res.writeHead(400).end('Local demo only');
        return;
      }
      const browserOrigin = 'http://' + req.headers.host;
      // Google redirects back to localhost, so the Worker must see that origin in this mode.
      const workerOrigin = google ? 'http://localhost:' + server.address().port : origin;
      if (google && req.headers.host !== new URL(workerOrigin).host) {
        res.writeHead(302, { Location: workerOrigin + req.url }).end();
        return;
      }
      const url = new URL(req.url, workerOrigin);
      if (url.origin !== workerOrigin) {
        res.writeHead(400).end('Local demo only');
        return;
      }
      if (!google && url.pathname === '/__demo' && req.method === 'POST') {
        if (req.headers.origin !== browserOrigin || req.headers['content-type'] !== 'application/json') {
          res.writeHead(403, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'คำขอไม่ถูกต้อง' }));
          return;
        }
        const chunks = [];
        let size = 0;
        for await (const part of req) {
          size += part.length;
          if (size > 1024) return res.writeHead(413).end();
          chunks.push(part);
        }
        const { role } = JSON.parse(Buffer.concat(chunks).toString());
        if (!Object.hasOwn(demoRoles, role)) {
          res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'ไม่พบบัญชีทดลอง' }));
          return;
        }
        res.writeHead(200, {
          'Set-Cookie': `baai_demo=${role}; Path=/; HttpOnly; SameSite=Strict`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        }).end('{"ok":true}');
        return;
      }
      const role = /(?:^|;\s*)baai_demo=(member|lead|admin|colleague)(?:;|$)/.exec(req.headers.cookie || '')?.[1] || 'member';
      const headers = new Headers(req.headers);
      if (!google) {
        headers.set('oai-authenticated-user-id', demoRoles[role]);
        if (headers.get('origin') === browserOrigin) headers.set('origin', origin);
      }
      googleEnv ??= google && googleEnvironment(google, server.address().port);
      const hasBody = !['GET', 'HEAD'].includes(req.method);
      const response = await worker.fetch(new Request(url, {
        method: req.method, headers,
        ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
      }), google ? { DB, ...googleEnv, ...openSignUp } : empty ? { DB, BAAI_AUTH_MODE: 'sites', BAAI_FILE_UPLOADS: uploads } : { DB, LOCAL_DEMO: true });
      const responseHeaders = Object.fromEntries(response.headers);
      // Sign-in sets two cookies at once, which a plain object would collapse into one.
      const cookies = response.headers.getSetCookie();
      if (cookies.length) responseHeaders['set-cookie'] = cookies;
      res.writeHead(response.status, responseHeaders);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error('Demo request failed', error.name);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'เกิดข้อผิดพลาดในระบบทดลอง' }));
    }
  });
  const stop = server.close.bind(server);
  // The callback runs only after the database is closed and unlocked.
  server.close = (callback) => stop((error) => { close().then(() => callback?.(error), callback); });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const google = process.env.BAAI_AUTH_MODE === 'google' ? process.env : undefined;
  if (google) googleEnvironment(google, 0);
  const fresh = process.env.BAAI_FRESH === '1';
  const demoPath = resolve(fresh ? process.env.BAAI_FRESH_DB || '.local/fresh-pg' :
    process.env.BAAI_DEMO_DB || (google ? '.local/google-pg' : '.local/demo-pg'));
  const server = await createDemoServer(demoPath, { google, fresh });
  // Flush the database before the process ends.
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.closeAllConnections();
      server.close(() => process.exit(0));
    });
  }
  server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => {
    console.log(`BAAI Team Hub ${fresh ? 'fresh start with Google sign-in' : google ? 'with Google sign-in' : 'demo'}: http://localhost:` + server.address().port);
  });
}
