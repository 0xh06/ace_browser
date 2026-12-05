const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS stats (
    key TEXT PRIMARY KEY,
    value INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS visitors (
    ip_hash TEXT PRIMARY KEY,
    visit_count INTEGER NOT NULL DEFAULT 1,
    last_visit TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS downloads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform TEXT NOT NULL,
    user_agent TEXT,
    ip_hash TEXT,
    timestamp TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    data TEXT,
    timestamp INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS csrf_sessions (
    session_id TEXT PRIMARY KEY,
    csrf_token TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    expires INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`
];

const DEFAULT_STATS = [
  ['total_downloads', 0],
  ['total_visitors', 0],
  ['active_users', 0]
];

function createDatabase(env = process.env) {
  const isVercel = Boolean(env.VERCEL);
  const remoteUrl = env.TURSO_DATABASE_URL;

  if (isVercel && !remoteUrl) {
    throw new Error('TURSO_DATABASE_URL is required on Vercel');
  }
  if (remoteUrl && !env.TURSO_AUTH_TOKEN) {
    throw new Error('TURSO_AUTH_TOKEN is required with TURSO_DATABASE_URL');
  }

  const localPath = path.resolve(env.DB_PATH || path.join(__dirname, 'website-stats.db'));
  const { createClient } = remoteUrl
    ? require('@libsql/client/web')
    : require('@libsql/client');
  const client = createClient({
    url: remoteUrl || pathToFileURL(localPath).href,
    authToken: env.TURSO_AUTH_TOKEN,
    intMode: 'number'
  });

  const statements = [
    ...SCHEMA,
    ...DEFAULT_STATS.map(([key, value]) => ({
      sql: 'INSERT OR IGNORE INTO stats (key, value) VALUES (?, ?)',
      args: [key, value]
    }))
  ];

  const ready = client.batch(statements, 'write').catch((error) => {
    console.error('Database initialization failed:', error);
    throw error;
  });
  ready.catch(() => {});

  function execute(sql, params = []) {
    return ready.then(() => client.execute({ sql, args: params }));
  }

  function normalizeArgs(params, callback) {
    if (typeof params === 'function') {
      return { args: [], callback: params };
    }
    return { args: params || [], callback };
  }

  function run(sql, params, callback) {
    const normalized = normalizeArgs(params, callback);
    const operation = execute(sql, normalized.args);

    if (normalized.callback) {
      operation.then(
        (result) => normalized.callback.call({
          changes: result.rowsAffected,
          lastID: Number(result.lastInsertRowid)
        }, null),
        (error) => normalized.callback(error)
      );
    }

    return operation;
  }

  function get(sql, params, callback) {
    const normalized = normalizeArgs(params, callback);
    const operation = execute(sql, normalized.args).then((result) => result.rows[0]);

    if (normalized.callback) {
      operation.then(
        (row) => normalized.callback(null, row),
        (error) => normalized.callback(error)
      );
    }

    return operation;
  }

  function all(sql, params, callback) {
    const normalized = normalizeArgs(params, callback);
    const operation = execute(sql, normalized.args).then((result) => result.rows);

    if (normalized.callback) {
      operation.then(
        (rows) => normalized.callback(null, rows),
        (error) => normalized.callback(error)
      );
    }

    return operation;
  }

  function batch(statements, mode = 'write') {
    return ready.then(() => client.batch(statements, mode));
  }

  return {
    all,
    batch,
    execute,
    get,
    ready,
    run
  };
}

module.exports = createDatabase();
