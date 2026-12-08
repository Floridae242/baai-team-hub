// Runs the built application on Node.js with PostgreSQL, for Azure App Service or Container Apps.
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { createPostgres } from './db/adapter.mjs';
import { databaseOptions } from './db/config.mjs';
import { cleanupEvents, recordJob } from './db/jobs.mjs';
import worker from './dist/server/index.js';

// Only these reach the application. `sites` and demo modes trust the caller, and Google sign-in skips the
// employee check, so none of them is offered here.
const applicationSettings = [
  'BAAI_AUTH_MODE', 'BAAI_PUBLIC_ORIGIN', 'BAAI_SESSION_SECRET', 'BAAI_BOOTSTRAP_ADMIN_SUBJECT', 'TEAM_SLUG',
  'ENTRA_TENANT_ID', 'ENTRA_CLIENT_ID', 'ENTRA_CLIENT_SECRET',
  'ZG_HUB_API_KEY', 'ZG_HUB_ORIGIN', 'ZG_HUB_CM_ENABLED', 'BAAI_SUPPORT_CONTACT', 'BAAI_ENVIRONMENT',
  'BAAI_LOG_VIEWER_SUBJECTS', 'BAAI_LOG_DESTINATION', 'BAAI_LOG_RETENTION_DAYS', 'BAAI_LEGACY_PAGES',
];

function publicOrigin(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    url = null;
  }
  const secure = url?.protocol === 'https:' || (url?.protocol === 'http:' && url.hostname === 'localhost');
  if (!secure || url.href !== url.origin + '/') {
    throw new Error('BAAI_PUBLIC_ORIGIN must be an HTTPS origin without a path (http://localhost for local checks).');
  }
  return url.origin;
}

// A fixed one-minute window per signed-in person, kept in this instance's memory.
// Returns 0 when the write may go ahead, otherwise the seconds left to wait.
export function createWriteLimiter(perMinute, clock = Date.now) {
  const windows = new Map();
  let nextSweep = 0;
  return (key) => {
    const now = clock();
    if (now >= nextSweep) {
      for (const [id, window] of windows) if (now >= window.ends) windows.delete(id);
      nextSweep = now + 60000;
    }
    let window = windows.get(key);
    if (!window || now >= window.ends) windows.set(key, window = { ends: now + 60000, used: 0 });
    window.used += 1;
    return window.used <= perMinute ? 0 : Math.ceil((window.ends - now) / 1000);
  };
}

export function serverConfig(env) {
  const mode = env.BAAI_AUTH_MODE || 'entra';
  if (mode !== 'entra') throw new Error('BAAI_AUTH_MODE must be entra (or left unset).');
  // Uploads stay off until IT has agreed how files are checked for malware and kept.
  const uploads = env.BAAI_FILE_UPLOADS || 'off';
  if (uploads !== 'on' && uploads !== 'off') throw new Error('BAAI_FILE_UPLOADS must be on or off.');
  const origin = publicOrigin(env.BAAI_PUBLIC_ORIGIN);
  const { ssl, connectionString } = databaseOptions(env);
  const workerEnv = { ...Object.fromEntries(applicationSettings.filter((name) => env[name]).map((name) => [name, env[name]])),
    BAAI_FILE_UPLOADS: uploads };
  const writesPerMinute = Number(env.BAAI_WRITE_LIMIT_PER_MINUTE || 60);
  if (!Number.isInteger(writesPerMinute) || writesPerMinute < 1) {
    throw new Error('BAAI_WRITE_LIMIT_PER_MINUTE must be a whole number above 0.');
  }
  return { origin, mode, workerEnv, ssl, connectionString, writesPerMinute, port: Number(env.PORT || 8080) };
}

const compressors = {
  br: (body, quality) => promisify(brotliCompress)(body, { params: { [constants.BROTLI_PARAM_QUALITY]: quality } }),
  gzip: (body, level) => promisify(gzip)(body, { level }),
};
const compressible = /^(?:text\/(?:html|css|javascript)|application\/json)\b/;

// The browser's preferred encoding of the two offered; `q=0` means it refuses that one.
function acceptedEncoding(header = '') {
  const offered = new Map(header.split(',').map((part) => {
    const [name, ...parameters] = part.trim().toLowerCase().split(';');
    return [name, parameters.some((parameter) => /^\s*q=0(?:\.0*)?$/.test(parameter))];
  }));
  return ['br', 'gzip'].find((name) => offered.get(name) === false);
}

// Assets of this build never change, so each is packed once and hard; everything else is packed lightly per request.
async function pack(req, response, body, packed) {
  const type = response.headers.get('content-type') || '';
  if (!compressible.test(type) || body.length < 1024) return { body, headers: {} };
  const encoding = acceptedEncoding(req.headers['accept-encoding']);
  if (!encoding) return { body, headers: { vary: 'Accept-Encoding' } };
  const lasting = response.headers.get('cache-control')?.includes('immutable');
  const key = lasting && encoding + req.url.split('?')[0];
  let result = key ? packed.get(key) : undefined;
  if (!result) {
    result = compressors[encoding](body, lasting ? 9 : 4);
    if (key) packed.set(key, result);
  }
  return { body: await result, headers: { vary: 'Accept-Encoding', 'content-encoding': encoding } };
}

async function forward(req, res, origin, workerEnv, application, packed) {
  const requestId = res.getHeader('x-request-id');
  // Only a path is accepted; Host and absolute request targets never choose the origin.
  if (!req.url.startsWith('/')) return res.writeHead(400).end();
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) return res.writeHead(405).end();
  const headers = new Headers(req.headers);
  headers.delete('oai-authenticated-user-id');
  const response = await application.fetch(new Request(origin + req.url, {
    method: req.method,
    headers,
    ...(req.method === 'POST' ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
  }), workerEnv);
  // One line per failure: enough to match a report to a log, never a body, query, cookie or token.
  if (response.status >= 500) logFailure(requestId, req, response.status);
  const responseHeaders = Object.fromEntries(response.headers);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) responseHeaders['set-cookie'] = cookies;
  const sent = await pack(req, response, Buffer.from(await response.arrayBuffer()), packed);
  res.writeHead(response.status, { ...responseHeaders, ...sent.headers });
  res.end(sent.body);
}

const logFailure = (requestId, req, status, error) => console.error(JSON.stringify({
  time: new Date().toISOString(), request_id: requestId, method: req.method, path: req.url.split('?')[0], status,
  ...(error ? { error } : {}),
}));

export function createServer(env, { database, application = worker } = {}) {
  const { origin, workerEnv, ssl, connectionString, writesPerMinute } = serverConfig(env);
  const writeLimit = createWriteLimiter(writesPerMinute);
  const packed = new Map();
  // Shorter than the browser's 20 seconds, so a stuck statement ends here and is logged.
  const DB = database ?? createPostgres({ connectionString, ssl, statementTimeoutMs: 15000 });
  const server = http.createServer((req, res) => {
    const requestId = randomUUID();
    res.setHeader('x-request-id', requestId);
    forward(req, res, origin, { ...workerEnv, DB, writeLimit, requestId, logOutput: (line) => console.log(line) }, application, packed).catch((error) => {
      logFailure(res.getHeader('x-request-id'), req, 500, error.name);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'ระบบขัดข้อง กรุณาลองอีกครั้ง' }));
    });
  });
  server.database = DB;
  // A database passed in belongs to the caller.
  if (!database) server.on('close', () => DB.close().catch(() => {}));
  return server;
}

// The start of this instance, and log cleanup once a day. Neither may stop the server.
function startupJobs(env, db) {
  const cleanup = () => cleanupEvents(db, env, worker.version).catch((error) => console.error('Log cleanup failed', error.code || error.name));
  recordJob(db, env, { code: 'APP_STARTED', module: 'app', outcome: 'success', version: worker.version }).then(cleanup);
  setInterval(cleanup, 24 * 60 * 60 * 1000).unref();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { port, mode, origin } = serverConfig(process.env);
    const server = createServer(process.env);
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.once(signal, () => {
        server.close(() => process.exit(0));
        server.closeIdleConnections();
        setTimeout(() => process.exit(0), 10000).unref();
      });
    }
    server.listen(port, '0.0.0.0', () => console.log(`BAAI Team Hub (${mode}) on port ${port} for ${origin}`));
    startupJobs(process.env, server.database);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
