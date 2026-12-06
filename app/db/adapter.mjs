// Gives PostgreSQL (server) and PGlite (demo and tests) the small database interface the Worker uses.
import pg from 'pg';

// Counts arrive as int8 and comparisons as boolean; the application expects numbers and 0/1.
const parsers = { 20: Number, 16: (value) => (value === true || value === 't' ? 1 : 0) };
const retryable = new Set(['40001', '40P01']);

export function toPositional(sql) {
  let position = 0;
  return sql.replace(/'(?:[^']|'')*'|\?/g, (match) => (match === '?' ? '$' + ++position : match));
}

export async function retrying(work, attempts = 5) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (!retryable.has(error.code) || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 10 * attempt));
    }
  }
}

const changed = (result) => ({ success: true, meta: { changes: result.changes } });

// `execute(sql, args)` resolves to { rows, changes }.
function prepared(execute) {
  return (sql) => ({
    bind(...args) {
      const text = toPositional(sql);
      return {
        sql,
        args,
        async first() { return (await execute(text, args)).rows[0] ?? null; },
        async all() { return { results: (await execute(text, args)).rows }; },
        async run() { return changed(await execute(text, args)); },
      };
    },
  });
}

function database({ execute, transaction, exec, close }) {
  return {
    prepare: prepared(execute),
    exec,
    close,
    transaction,
    batch: (statements) => transaction(async (tx) => {
      const results = [];
      for (const { sql, args } of statements) results.push(await tx.prepare(sql).bind(...args).run());
      return results;
    }),
  };
}

export async function createPglite({ dataDir } = {}) {
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = await PGlite.create({ ...(dataDir ? { dataDir } : {}), parsers });
  const through = (client) => async (sql, args) => {
    const result = await client.query(sql, args);
    return { rows: result.rows, changes: result.fields.length ? result.rows.length : result.affectedRows ?? 0 };
  };
  return database({
    execute: through(lite),
    exec: async (sql) => { await lite.exec(sql); },
    close: () => lite.close(),
    // PGlite has one connection; its own transaction API keeps other callers out until it ends.
    transaction: (work) => lite.transaction((tx) => work({
      prepare: prepared(through(tx)),
      exec: async (sql) => { await tx.exec(sql); },
    })),
  });
}

// `statementTimeoutMs` is for the running application; a migration may rightly take longer.
export function createPostgres({ connectionString, ssl = { rejectUnauthorized: true }, max = 10, statementTimeoutMs = 0 }) {
  const url = new URL(connectionString);
  // A sslmode in the URL would silently replace the `ssl` option.
  url.searchParams.delete('sslmode');
  const pool = new pg.Pool({
    connectionString: url.href,
    ssl,
    max,
    connectionTimeoutMillis: 10000,
    // Permission checks live inside the SQL, so concurrent writes must not interleave.
    // JIT is off: compiling the knowledge search cost about fifteen times the query itself.
    options: '-c default_transaction_isolation=serializable -c jit=off' +
      (statementTimeoutMs ? ` -c statement_timeout=${Math.trunc(statementTimeoutMs)}` : ''),
    types: { getTypeParser: (oid, format) => parsers[oid] ?? pg.types.getTypeParser(oid, format) },
  });
  // An idle connection dropped by the server must not stop the process.
  pool.on('error', (error) => console.error('Database connection lost', error.code || error.name));
  const through = (client) => async (sql, args) => {
    const result = await client.query(sql, args);
    return { rows: result.rows, changes: result.rowCount ?? 0 };
  };
  const transaction = (work) => retrying(async () => {
    const client = await pool.connect();
    let broken;
    // While a client is checked out the pool does not listen, and an unheard error ends the process.
    const lost = (error) => {
      broken = error;
      console.error('Database connection lost', error.code || error.name);
    };
    client.on('error', lost);
    try {
      await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      const result = await work({
        prepare: prepared(through(client)),
        exec: async (sql) => { await client.query(sql); },
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch((failure) => { broken = failure; });
      throw error;
    } finally {
      client.removeListener('error', lost);
      client.release(broken);
    }
  });
  return database({
    execute: (sql, args) => retrying(() => through(pool)(sql, args)),
    exec: async (sql) => { await pool.query(sql); },
    close: () => pool.end(),
    transaction,
  });
}
