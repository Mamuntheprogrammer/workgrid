/*
 * Supabase/Postgres sync service.
 *
 * Keeps one small connection pool for the desktop app and exposes semantic
 * operations to the renderer. The table is created automatically the first
 * time a connection succeeds, so users only need to paste a connection string.
 */
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

const SETTINGS_FILE = 'workgrid-desktop.json';
const TABLE = 'public.workgrid_workspaces';

let pool = null;
let poolConnectionString = '';
let schemaReady = false;

/* ------------------------------------------------------------------ */
/* Settings (connection string lives here, not in the browser storage) */
/* ------------------------------------------------------------------ */

function settingsPath() {
  return path.join(app.getPath('userData'), SETTINGS_FILE);
}

function readSettings() {
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSettings(settings) {
  const file = settingsPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(settings, null, 2), { mode: 0o600 });
}

/* ------------------------------------------------------------------ */
/* Connection handling                                                 */
/* ------------------------------------------------------------------ */

function normalizeConnectionString(raw) {
  const value = String(raw || '').trim();
  if (!value) {
    throw new Error('Paste your Supabase connection string first.');
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('That is not a valid connection string. Copy it again from Supabase.');
  }

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('Use a Postgres connection string (it starts with postgresql://).');
  }
  if (!url.hostname) {
    throw new Error('The connection string is missing a host.');
  }

  // node-postgres does not read sslmode the way libpq does. TLS is chosen
  // explicitly below, so drop these params to avoid inconsistent behavior.
  url.searchParams.delete('sslmode');
  url.searchParams.delete('ssl');
  return url.toString();
}

function sslFor(connectionString) {
  const hostname = new URL(connectionString).hostname;
  const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  return local ? false : { rejectUnauthorized: false };
}

function createPool(connectionString) {
  const newPool = new Pool({
    connectionString,
    ssl: sslFor(connectionString),
    max: 2,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 12000,
    allowExitOnIdle: true,
    application_name: 'workgrid-desktop',
  });
  newPool.on('error', (error) => {
    console.error('[workgrid-sync] idle client error:', error.message);
  });
  return newPool;
}

function getPool(connectionString) {
  if (pool && poolConnectionString === connectionString) {
    return pool;
  }
  if (pool) {
    pool.end().catch(() => {});
  }
  pool = createPool(connectionString);
  poolConnectionString = connectionString;
  schemaReady = false;
  return pool;
}

async function ensureSchema(client) {
  if (schemaReady) return;
  await client.query(`
    create table if not exists ${TABLE} (
      id text primary key,
      data jsonb not null,
      updated_at timestamptz not null default now(),
      updated_by text,
      version bigint not null default 1
    )
  `);
  // Upgrade tables created by earlier builds.
  await client.query(
    `alter table ${TABLE} add column if not exists version bigint not null default 1`
  );
  schemaReady = true;
}

function requireConnectionString() {
  const connectionString = readSettings().connectionString;
  if (!connectionString) {
    throw new Error('Not connected yet. Add your Supabase connection string to start syncing.');
  }
  return connectionString;
}

function friendlyError(error) {
  if (!error) return 'Unknown error.';
  const byCode = {
    ECONNREFUSED: 'Connection refused. Check the host and port in the connection string.',
    ENOTFOUND: 'Database host not found. Check the connection string.',
    EAI_AGAIN: 'Could not look up the database host. Check your internet connection.',
    ETIMEDOUT: 'Connection timed out. Check your internet connection and the host.',
    '28P01': 'Wrong database password in the connection string.',
    '28000': 'The database rejected this login. Check the username, password, and that the Supabase project is active.',
    '3D000': 'The database does not exist. Use the full connection string from Supabase.',
    '42501': 'This database user is not allowed to create the sync table. Use the default postgres user from Supabase.',
    '42P01': 'The sync table is missing and could not be created.',
  };
  if (error.code && byCode[error.code]) {
    return byCode[error.code];
  }
  const message = String(error.message || error);
  if (/tenant.*not found|project.*paused/i.test(message)) {
    return 'Supabase project was not found or is paused. Resume it in the Supabase dashboard and retry.';
  }
  return message.slice(0, 500);
}

async function safe(operation) {
  try {
    return await operation();
  } catch (error) {
    return { ok: false, error: friendlyError(error) };
  }
}

/* ------------------------------------------------------------------ */
/* Sync operations                                                     */
/* ------------------------------------------------------------------ */

async function connect(rawConnectionString) {
  const connectionString = normalizeConnectionString(rawConnectionString);
  const candidate = createPool(connectionString);
  let client = null;

  try {
    client = await candidate.connect();
    const info = await client.query('select version() as version, current_database() as database');
    await ensureSchema(client);
    client.release();
    client = null;

    const previous = pool;
    pool = candidate;
    poolConnectionString = connectionString;
    schemaReady = true;
    if (previous && previous !== candidate) {
      previous.end().catch(() => {});
    }

    writeSettings({ ...readSettings(), connectionString });
    return {
      ok: true,
      connectionString,
      database: info.rows[0].database,
      version: info.rows[0].version,
    };
  } catch (error) {
    if (client) {
      try {
        client.release();
      } catch {
        /* ignore */
      }
    }
    candidate.end().catch(() => {});
    throw error;
  }
}

async function pull() {
  const connectionString = requireConnectionString();
  const activePool = getPool(connectionString);
  const client = await activePool.connect();
  try {
    await ensureSchema(client);
    const result = await client.query(
      `select id, data, updated_at, updated_by, version from ${TABLE}`
    );
    return {
      ok: true,
      rows: result.rows.map((row) => ({
        id: row.id,
        data: row.data,
        updatedAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at || ''),
        updatedBy: row.updated_by || null,
        version: Number(row.version) || 1,
      })),
    };
  } finally {
    client.release();
  }
}

function isWorkspacePayload(value) {
  return (
    value &&
    typeof value === 'object' &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    Array.isArray(value.items)
  );
}

function normalizeVersion(value) {
  const version = Math.trunc(Number(value));
  return Number.isFinite(version) && version >= 1 ? version : null;
}

async function push(payload) {
  const connectionString = requireConnectionString();
  const rawUpserts = Array.isArray(payload && payload.upserts) ? payload.upserts : [];
  const rawDeletes = Array.isArray(payload && payload.deletes) ? payload.deletes : [];
  const updatedBy = String((payload && payload.updatedBy) || '').slice(0, 120) || null;

  // New clients send { workspace, expectedVersion }. Plain workspace objects
  // and id strings are accepted from older builds as unconditional writes.
  const upserts = rawUpserts.map((entry) => {
    if (entry && typeof entry === 'object' && entry.workspace) {
      return {
        workspace: entry.workspace,
        expectedVersion: normalizeVersion(entry.expectedVersion),
        conditional: true,
      };
    }
    return { workspace: entry, expectedVersion: null, conditional: false };
  });

  const deletes = rawDeletes
    .map((entry) => {
      if (typeof entry === 'string') {
        return entry ? { id: entry, expectedVersion: null, conditional: false } : null;
      }
      if (entry && typeof entry === 'object' && typeof entry.id === 'string' && entry.id) {
        return {
          id: entry.id,
          expectedVersion: normalizeVersion(entry.expectedVersion),
          conditional: entry.expectedVersion !== null && entry.expectedVersion !== undefined,
        };
      }
      return null;
    })
    .filter(Boolean);

  if (upserts.length === 0 && deletes.length === 0) {
    return { ok: true, pushed: 0, deleted: 0, conflicts: 0 };
  }

  for (const entry of upserts) {
    if (!isWorkspacePayload(entry.workspace)) {
      throw new Error('Refusing to sync a malformed workspace payload.');
    }
  }

  const activePool = getPool(connectionString);
  const client = await activePool.connect();
  let pushed = 0;
  let deleted = 0;
  let conflicts = 0;

  try {
    await ensureSchema(client);
    await client.query('begin');

    for (const entry of upserts) {
      const workspace = entry.workspace;

      if (!entry.conditional) {
        await client.query(
          `insert into ${TABLE} (id, data, updated_at, updated_by, version)
           values ($1, $2::jsonb, now(), $3, 1)
           on conflict (id) do update
             set data = excluded.data,
                 updated_at = now(),
                 updated_by = excluded.updated_by,
                 version = ${TABLE}.version + 1`,
          [workspace.id, JSON.stringify(workspace), updatedBy]
        );
        pushed += 1;
        continue;
      }

      if (entry.expectedVersion === null) {
        // Only insert when the workspace is still absent remotely.
        const result = await client.query(
          `insert into ${TABLE} (id, data, updated_at, updated_by, version)
           values ($1, $2::jsonb, now(), $3, 1)
           on conflict (id) do nothing`,
          [workspace.id, JSON.stringify(workspace), updatedBy]
        );
        if (result.rowCount === 1) pushed += 1;
        else conflicts += 1;
        continue;
      }

      // Only update the exact version we merged against.
      const result = await client.query(
        `update ${TABLE}
            set data = $2::jsonb,
                updated_at = now(),
                updated_by = $3,
                version = version + 1
          where id = $1 and version = $4`,
        [workspace.id, JSON.stringify(workspace), updatedBy, entry.expectedVersion]
      );
      if (result.rowCount === 1) pushed += 1;
      else conflicts += 1;
    }

    for (const entry of deletes) {
      if (!entry.conditional) {
        const result = await client.query(`delete from ${TABLE} where id = $1`, [entry.id]);
        deleted += result.rowCount;
        continue;
      }

      if (entry.expectedVersion === null) {
        const result = await client.query(`delete from ${TABLE} where id = $1`, [entry.id]);
        if (result.rowCount === 1) deleted += 1;
        else conflicts += 1;
        continue;
      }

      const result = await client.query(
        `delete from ${TABLE} where id = $1 and version = $2`,
        [entry.id, entry.expectedVersion]
      );
      if (result.rowCount === 1) deleted += 1;
      else conflicts += 1;
    }

    await client.query('commit');
    return { ok: true, pushed, deleted, conflicts };
  } catch (error) {
    try {
      await client.query('rollback');
    } catch {
      /* ignore */
    }
    throw error;
  } finally {
    client.release();
  }
}

function disconnect() {
  const settings = readSettings();
  delete settings.connectionString;
  writeSettings(settings);

  if (pool) {
    pool.end().catch(() => {});
  }
  pool = null;
  poolConnectionString = '';
  schemaReady = false;
}

function getSettings() {
  const connectionString = readSettings().connectionString || null;
  return { ok: true, connectionString };
}

function shutdown() {
  if (pool) {
    pool.end().catch(() => {});
    pool = null;
  }
}

function registerIpc(ipcMain) {
  ipcMain.handle('sync:get-settings', () => safe(async () => getSettings()));
  ipcMain.handle('sync:connect', (_event, connectionString) =>
    safe(() => connect(connectionString))
  );
  ipcMain.handle('sync:disconnect', () =>
    safe(async () => {
      disconnect();
      return { ok: true };
    })
  );
  ipcMain.handle('sync:pull', () => safe(() => pull()));
  ipcMain.handle('sync:push', (_event, payload) => safe(() => push(payload)));
}

module.exports = {
  registerIpc,
  shutdown,
};
