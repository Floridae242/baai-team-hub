// Database connection settings shared by the server and the migration script.
const localHosts = new Set(['localhost', '127.0.0.1', 'host.docker.internal']);
// sslmode is removed before connecting; the others do not affect security.
const urlParameters = new Set(['sslmode', 'application_name', 'connect_timeout']);

export function databaseOptions(env) {
  if (!env.DATABASE_URL) throw new Error('Set DATABASE_URL.');
  let url;
  try {
    url = new URL(env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL is not a valid connection URL.');
  }
  // The driver lets URL parameters override TLS, host and session options.
  const unexpected = [...url.searchParams.keys()].filter((key) => !urlParameters.has(key));
  if (unexpected.length) throw new Error(`DATABASE_URL may not set: ${unexpected.join(', ')}`);
  const host = url.hostname;
  if (env.BAAI_DB_INSECURE_LOCAL !== '1') return { connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: true } };
  if (!localHosts.has(host)) throw new Error('BAAI_DB_INSECURE_LOCAL is only allowed for a database on this machine.');
  return { connectionString: env.DATABASE_URL, ssl: false };
}
