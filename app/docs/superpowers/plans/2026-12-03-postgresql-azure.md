# PostgreSQL + Azure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native; no subagents unless the owner asks). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** BAAI Team Hub stores all data in PostgreSQL and runs as a Node.js container that can be deployed to Azure, with unchanged screens, permissions and API behaviour.

**Architecture:** The existing `fetch` handler stays. A thin adapter keeps the `env.DB` shape (`prepare/bind/first/all/run/batch`) on top of `pg` (server) or PGlite (demo, tests). SQLite-only SQL is rewritten in place.

**Tech Stack:** Node 24, PostgreSQL 18, `pg@8.23.1`, `@electric-sql/pglite@0.5.17`, esbuild, Docker.

**Spec:** `docs/superpowers/specs/2026-12-03-postgresql-azure-design.md`

## Global Constraints

- `@electric-sql/pglite` is pinned to exactly `0.5.17` (PostgreSQL 18.7). 0.6.x is PostgreSQL 19.
- Dates and times stay `TEXT` ISO strings; booleans stay `INTEGER` 0/1. Every `TEXT` column is `COLLATE "C"`.
- Only `server.mjs`, `scripts/` and `tests/` import `db/`. `pg` and PGlite never enter the worker bundle.
- Production accepts `BAAI_AUTH_MODE` `entra` or `google` only. `sites` and demo are refused.
- No Azure resource, deploy, or push. Do not print values from `.local/google.env`.
- No git here: "checkpoint" means tests green and `docs/PROJECT_STATUS.md` updated (required by `AGENTS.md` after each deliverable).
- Existing assertions are kept. The only replaced checks are the two named in Task 3.
- Do not touch the running `supabase_*_PorChai` containers. Test containers are named `baai-test-*`, bound to 127.0.0.1.

## Spike results this plan relies on (PostgreSQL 18.6 and PGlite)

| Observed | Consequence |
| --- | --- |
| `? IS NULL OR …` fails with 42P18 | write `?::text IS NULL` |
| `json_object(k,v,…)` does not exist; `json_build_object` cannot infer `$n` | `json_build_object` with a cast on every parameter |
| `COUNT`/`SUM` arrive as int8, `EXISTS` as boolean | type parsers: OID 20 → `Number`, OID 16 → 0/1 |
| `INSERT … SELECT ?,…` infers target column types | no casts needed there |
| default collation differs (`en_US.utf8` vs `C`) | `COLLATE "C"` on columns |
| duplicates report `code=23505` and a constraint name | map errors by code and constraint |
| PGlite `transaction()` isolates concurrent callers | use it, never raw `BEGIN` on PGlite |

## Review Focus

1. Text containing U+0000 (pasted from other tools): PostgreSQL rejects it. Expect a 400 message, not a 500. (Task 3)
2. Database restarts or drops an idle connection: the server stays up and the next request works. (Task 4)
3. Two admins demote each other at the same moment: at least one active admin remains. (Task 4)
4. Write conflicts that outlast the retries: a 409 "reload and try again" message, not a 500. (Task 1, Task 3)
5. A forged identity header, `Host`, or a `//other-host/...` path against the Azure server: ignored; the origin stays `BAAI_PUBLIC_ORIGIN`. (Task 6)

---

### Task 0: Backup and dependencies

**Files:** Create `work/backup-before-postgres/` (workspace root's `work/`); Modify `package.json`, `package-lock.json`

- [x] Copy `app/` without `node_modules` and `dist` to `../work/backup-before-postgres/`. Verify: `diff -rq` reports only the excluded folders.
- [x] `npm install pg@8.23.1` and `npm install --save-exact @electric-sql/pglite@0.5.17` (PGlite in `dependencies` too is not wanted: use `-D`). Verify: `package.json` has `pg` under dependencies, `@electric-sql/pglite` `"0.5.17"` under devDependencies.
- [x] Run `npm test`. Expected: 58 pass (baseline before any code change).

### Task 1: Database adapter

**Files:** Create `db/adapter.mjs`, `tests/adapter.test.mjs`; Modify `package.json` (`test` list)

**Interfaces — Produces:**
- `toPositional(sql: string): string` — `?` → `$1…`, ignoring `?` inside quoted literals.
- `createPglite({ dataDir }?): Promise<Database>`; `createPostgres({ connectionString, ssl, max }): Database`
- `Database`: `prepare(sql).bind(...args)` → `{ sql, args, first(): Promise<row|null>, all(): Promise<{results}>, run(): Promise<{success:true, meta:{changes:number}}> }`; `batch(statements): Promise<runResult[]>`; `transaction(async (tx) => T): Promise<T>` (`tx.prepare` same shape); `exec(sqlText): Promise<void>`; `close(): Promise<void>`.
- `retrying(work: () => Promise<T>, attempts = 5): Promise<T>` — reruns on error code `40001` or `40P01`; rethrows the last error.

- [x] Write failing tests:
  - `toPositional("SELECT '?' , ?, ?")` equals `"SELECT '?' , $1, $2"`.
  - `SELECT COUNT(*) AS n, EXISTS(SELECT 1) AS e` returns `{ n: 0 or 1 as number, e: 1 }` (`typeof n === 'number'`).
  - `run()` on `INSERT … ON CONFLICT DO NOTHING` gives `meta.changes` 1 then 0; `first()` with no row is `null`.
  - `batch` with a failing second statement leaves the first one unapplied.
  - a `run()` issued while a `transaction` that throws is open survives the rollback.
  - `retrying` runs a function that throws `{code:'40001'}` twice then returns, 3 calls; always-throwing stops at 5 and rethrows `40001`; other codes are not retried.
- [x] Run `node --test tests/adapter.test.mjs` → FAIL (module missing).
- [x] Implement. `createPostgres`: `pg.Pool` with `types` parsers from the table above, startup option `-c default_transaction_isolation=serializable`, `pool.on('error', …)` that logs the error code only; strip `sslmode` from the URL and use the `ssl` argument. Every single statement and every batch/transaction goes through `retrying`; a batch uses one dedicated client from `pool.connect()`, `BEGIN ISOLATION LEVEL SERIALIZABLE`, rollback and release on error. `createPglite`: same parsers, `lite.transaction` for batch.
- [x] Run → PASS.

### Task 2: Schema and migrations

**Files:** Create `db/migrations/001_schema.sql`, `db/migrate.mjs`, `scripts/migrate.mjs`; Test `tests/adapter.test.mjs`; Modify `package.json` (`"db:migrate": "node scripts/migrate.mjs"`)

**Interfaces — Produces:** `migrate(db: Database): Promise<string[]>` (names applied now). `scripts/migrate.mjs` reads `DATABASE_URL`.

- [x] Failing tests: `migrate` returns `['001_schema.sql']` then `[]`; a row `999_future.sql` in `schema_migrations` makes it reject with `/newer than this application/`; team slug `baai` exists with id `6ca3446a-a02b-48f8-b7c5-f19d77035307`; overlapping `reporting_periods` insert rejects with `code '23P01'`, `constraint 'reporting_period_overlap'`; a reply moves `last_activity_at` forward and never backward.
- [x] Write `001_schema.sql` from the migrated SQLite result of `drizzle/0000–0007`, keeping column order per table (read it with `PRAGMA table_info` on a fresh `openDB()`; seeds insert positionally). Omit legacy tables `members` and `records` (no real data exists). Drop the `typeof()` check. Name constraints `reporting_periods_start_unique` (team_id,site_id,starts_on) and `sites_code_unique` (team_id,site_code). Triggers become plpgsql functions; overlap raises `USING ERRCODE='23P01', CONSTRAINT='reporting_period_overlap'`; reply activity uses `GREATEST`.
- [x] `migrate`: create `schema_migrations(version text primary key)`; inside one transaction take `pg_advisory_xact_lock`, apply missing files in name order. `db.transaction`'s `tx` must also expose `exec`.
- [x] Run → PASS.

### Task 3: Port the application SQL, seeds and API tests

**Files:** Modify `worker/{community,actions,knowledge,social,index,input}.js`, `scripts/seed.mjs`, `tests/{worker,knowledge,learning,social,google,entra}.test.mjs`; Create `tests/support/db.mjs`

**Interfaces — Produces:**
- `seedDemo(db, now?)`, `seedDemoCommunity(db)`, `seedKnowledge(db, now?)` — async, take a `Database`.
- `testDB(t, { seed = true, dataDir } = {}): Promise<Database>` — migrated; PGlite by default; with `TEST_DATABASE_URL` it creates a database `baai_test_<hex>` on that server and drops it in `t.after`.

- [x] Convert the test harness and the six test files to the async adapter. `changeBeforeStatement(db, match, change)` wraps `first/all/run/batch` and awaits `change()` before the first matching execution (before a batch starts, never inside it). `/FOREIGN KEY/` assertions become `{ code: '23503' }`.
- [x] Replace two checks: "migration preserves original rows…" → covered by Task 2's idempotent/newer-schema tests (legacy SQLite tables no longer exist); "writes persist after reopening" keeps its assertions with a PGlite `dataDir`.
- [x] Add failing tests: title `'a\u0000b'` posted to `/community` → 400, no row; `/community/%00` → 400 or 404; a database whose `batch` always throws `{code:'40001'}` makes a comment POST return 409 with the existing conflict message.
- [x] Run `npm test` → FAIL.
- [x] Rewrite SQL:
  - `instr(a,b)` → `strpos(a,b)`.
  - `? IS NULL` → `?::text IS NULL` everywhere (community, actions, knowledge).
  - `json_each(?)` → `SELECT value FROM json_array_elements_text(?::json) AS items(value)`.
  - `json_group_array`/`json_object` aggregates → `COALESCE(json_agg(… ORDER BY …),'[]')` and `json_build_object`; cast the outermost value `::text` so the existing `JSON.parse` calls keep working; nested tags stay `json`. Audit `details` use `json_build_object(…)::text` with `?::text` / `?::integer`.
  - `p.author_rank=1 AND ?` → `p.author_rank=1 AND ?=1`.
  - month filter → `to_char(p.published_at::timestamptz AT TIME ZONE 'Asia/Bangkok','YYYY-MM')=?`.
  - tag list → `SELECT name FROM (SELECT DISTINCT tag.name …) names ORDER BY lower(name),name`.
  - `changes()=1` (member enrolment, bootstrap admin) → one data-modifying CTE: `WITH added AS (INSERT INTO memberships … RETURNING …) INSERT INTO audit_events … FROM added`. Keep `created.meta.changes` meaning "membership added".
  - seeds: `INSERT OR IGNORE` → `ON CONFLICT DO NOTHING`; `BEGIN` blocks → `db.transaction`; remove the legacy `records` guard.
- [x] `worker/index.js` error mapping, by `error.code`/`error.constraint`: `reporting_period_overlap` or `reporting_periods_start_unique` → existing 409 overlap text; `sites_code_unique` → existing 409 site-code text; `40001`/`40P01` → 409 conflict text; `22021` → 400 `ข้อความมีอักขระที่ระบบไม่รองรับ`.
- [x] Run `npm test` until all pass. Any other failure: use superpowers:systematic-debugging, do not weaken the assertion.
- [x] Checkpoint: update `docs/PROJECT_STATUS.md`.

### Task 4: Real PostgreSQL and concurrency

**Files:** Create `tests/concurrency.test.mjs`, `scripts/test-pg.sh`; Modify `package.json` (`"test:pg": "bash scripts/test-pg.sh"`)

- [x] `test-pg.sh`: start `postgres:18` as `baai-test-pg` (`--rm`, `127.0.0.1:55440`, trust auth), wait for `pg_isready -h 127.0.0.1`, export `TEST_DATABASE_URL`, run the API test files plus `tests/concurrency.test.mjs` with `--test-concurrency=1`, stop the container on exit.
- [x] `concurrency.test.mjs` throws if `TEST_DATABASE_URL` is unset (no silent skip). Each race repeats 20 times:
  - two overlapping periods for one site → statuses `[200,409]`, one row;
  - same new member twice → `[200,409]`, one membership, one `member_enrolled`;
  - two bootstrap calls on an empty database → one admin, one `admin_bootstrapped`;
  - two edits of one proposal with the same version → `[200,409]`;
  - two admins demoting each other → active admin count ≥ 1;
  - after `pg_terminate_backend` of the app's idle connections, the next `GET /api/state` returns 200.
- [x] Run `npm run test:pg` → all pass. If a race fails, fix the guard (lock or constraint) and keep the test.

### Task 5: Local demo and browser tests

**Files:** Modify `scripts/dev.mjs`, the eight `tests/*-browser.test.mjs`/`ux-polish`/`browser` files that call `createDemoServer`; Delete `scripts/local-db.mjs` (backed up)

**Interfaces — Produces:** `createDemoServer(dataDir | ':memory:', { google }?): Promise<http.Server>`; closing the server closes the database.

- [x] Add `await` at every `createDemoServer` call. Default dirs: `.local/demo-pg`, `.local/google-pg` (`BAAI_DEMO_DB` still overrides). Keep the refusal of a non-demo database.
- [x] Run `npm run test:ui` → 45 pass.
- [x] Stop the running `dev:google` task, start it once so the new database is created, stop it, add the second Google admin the owner asked for (same insert as `addLocalAdmin`, address taken from the chat, not written into any file in the project), start it again. Verify: `/api/health` 200 and two active `google:` admins.
- [x] Checkpoint: update `docs/PROJECT_STATUS.md`.

### Task 6: Azure server and image

**Files:** Create `server.mjs`, `Dockerfile`, `.dockerignore`, `tests/server.test.mjs`; Modify `package.json` (`"start": "node server.mjs"`, add test to `test`)

**Interfaces — Produces:** `createServer(env, { database }?): http.Server`; `serverConfig(env)` returning `{ origin, mode, workerEnv, ssl, port }`, throwing on bad input.

- [x] Failing tests:
  - `serverConfig` throws for mode `sites`, any unknown mode, missing `DATABASE_URL`, missing `BAAI_PUBLIC_ORIGIN`, a non-HTTPS origin that is not `http://localhost`;
  - `workerEnv` has no `LOCAL_DEMO` even if set in `env`;
  - `BAAI_DB_INSECURE_LOCAL=1` is accepted only for DB host `localhost`, `127.0.0.1`, `host.docker.internal`; otherwise `ssl` is `{ rejectUnauthorized: true }`;
  - a request with `oai-authenticated-user-id` and `Host: evil.example` to `/api/state` → 401;
  - path `//evil.example/api/state` is handled on the configured origin (not 200, no redirect to evil.example).
- [x] Implement. Request URL is `origin + req.url` only when `req.url` starts with `/`, else 400. Pass the worker an explicit allowlist: `BAAI_AUTH_MODE, BAAI_PUBLIC_ORIGIN, BAAI_SESSION_SECRET, BAAI_BOOTSTRAP_ADMIN_SUBJECT, TEAM_SLUG, ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_HOSTED_DOMAIN, ZG_HUB_API_KEY, ZG_HUB_CM_ENABLED`, plus `DB` (confirm with `grep` on `worker/` that no other name is read). Strip `oai-authenticated-user-id`. Preserve multiple `Set-Cookie`. Listen on `0.0.0.0:${PORT||8080}`; on `SIGTERM` close server then database. No auto-migrate.
- [x] `Dockerfile`: `node:24-alpine`, build stage runs `npm ci && npm run build`; runtime stage has production dependencies, `dist/`, `db/`, `server.mjs`, `scripts/migrate.mjs`; runs as `node`. `.dockerignore` excludes `.local`, `node_modules`, `dist`, `*.env`, `work`, `tests`.
- [x] Verify the image: build; start `baai-test-pg`; run `node scripts/migrate.mjs` from the image; run the app with `BAAI_AUTH_MODE=google`, throwaway test values, `BAAI_DB_INSECURE_LOCAL=1`, database host `host.docker.internal`. Expected: `GET /api/health` → `{"ok":true}`, `GET /api/state` → 401. `docker run --rm <image> ls -a /app` shows no `.local` or `*.env`. Remove the test containers.

### Task 7: Retire Cloudflare/Sites pieces and document

**Files:** Delete `drizzle/`, `wrangler.entra.example.toml`, `.openai/` (if present); Modify `scripts/{build,validate-artifact,verify-production}.mjs`, `README.md`, `docs/{operations,pilot-guide,PROJECT_STATUS}.md`, `.gitignore` if present

- [x] Remove `.openai`/`drizzle` copying from `build.mjs` and the manifest check from `validate-artifact.mjs`; replace the "D1" wording in `verify-production.mjs`.
- [x] Document: variable names only; `npm run db:migrate` before each release; Key Vault/App Settings; Azure Database for PostgreSQL 18 with TLS; no PgBouncer transaction pooling in front without re-checking the startup option; backup (point-in-time restore) and rollback; SQL Server not connected; not verified on Azure.
- [x] `grep -rniE "d1|drizzle|sqlite|wrangler|sites hosting" --exclude-dir={node_modules,dist,superpowers} .` → every hit is either history in `PROJECT_STATUS.md` or fixed.
- [x] Final: `npm run build && node scripts/validate-artifact.mjs && npm test && npm run test:pg && npm run test:ui`, all pass; image check from Task 6 repeated. Update the spec status and `docs/PROJECT_STATUS.md`.
