import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'

const DB_FILE = process.env.DATABASE_FILE || path.join(process.cwd(), 'data', 'site.db')

const COLLECTIONS_SCHEMA = `
  CREATE TABLE IF NOT EXISTS collections (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS collections_user ON collections(user_id, updated_at);

  CREATE TABLE IF NOT EXISTS collection_items (
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (collection_id, project_id)
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS collection_items_project ON collection_items(project_id);
`

const MIGRATIONS = [
  `
  CREATE TABLE meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL,
    username_lower TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE INDEX sessions_user ON sessions(user_id);

  CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL,
    project_type TEXT NOT NULL,
    title TEXT NOT NULL,
    icon_url TEXT,
    updated_at INTEGER NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE favorites (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, project_id)
  ) WITHOUT ROWID;

  CREATE TABLE download_history (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX download_history_user ON download_history(user_id, created_at);
  `,
  `
  ALTER TABLE favorites ADD COLUMN seen_at INTEGER NOT NULL DEFAULT 0;
  UPDATE favorites SET seen_at = created_at;
  `,
  `
  DROP TABLE IF EXISTS reactions;
  `,
  `
  CREATE TABLE update_dismissals (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    PRIMARY KEY (user_id, project_id)
  ) WITHOUT ROWID;
  `,
  `
  DROP TABLE update_dismissals;
  CREATE TABLE update_dismissals (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    variant TEXT NOT NULL DEFAULT '',
    version_id TEXT NOT NULL,
    PRIMARY KEY (user_id, project_id, variant)
  ) WITHOUT ROWID;

  CREATE TABLE installs (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    variant TEXT NOT NULL,
    version_id TEXT NOT NULL,
    version_number TEXT NOT NULL,
    version_type TEXT NOT NULL,
    loaders TEXT NOT NULL,
    game_version TEXT NOT NULL,
    published_at INTEGER NOT NULL,
    downloaded_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, project_id, variant)
  ) WITHOUT ROWID;
  `,
  `
  CREATE TABLE signup_log (
    id INTEGER PRIMARY KEY,
    ip_key TEXT NOT NULL,
    subnet_key TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX signup_log_ip ON signup_log(ip_key, created_at);
  CREATE INDEX signup_log_subnet ON signup_log(subnet_key, created_at);
  `,
  `
  DROP TABLE IF EXISTS trend_last;
  DROP TABLE IF EXISTS trend_points;
  DELETE FROM meta WHERE key LIKE 'trend_%';
  `,
  `
  CREATE INDEX favorites_project ON favorites(project_id);
  `,
  `
  ALTER TABLE users ADD COLUMN github_id INTEGER;
  CREATE UNIQUE INDEX users_github ON users(github_id) WHERE github_id IS NOT NULL;
  `,
  `
  ALTER TABLE users ADD COLUMN telegram_id INTEGER;
  CREATE UNIQUE INDEX users_telegram ON users(telegram_id) WHERE telegram_id IS NOT NULL;
  `,
  `
  ALTER TABLE users ADD COLUMN telegram_notify INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE users ADD COLUMN telegram_checked_at INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE users ADD COLUMN locale TEXT;

  CREATE TABLE update_notifications (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    variant TEXT NOT NULL DEFAULT '',
    version_id TEXT NOT NULL,
    PRIMARY KEY (user_id, project_id, variant)
  ) WITHOUT ROWID;
  `,
  `
  CREATE TABLE notify_mutes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, project_id)
  ) WITHOUT ROWID;
  `,
  `
  ALTER TABLE users ADD COLUMN telegram_skip_downloads INTEGER NOT NULL DEFAULT 0;
  `,
  `
  ALTER TABLE users RENAME COLUMN telegram_skip_downloads TO skip_download_updates;
  ALTER TABLE users ADD COLUMN record_history INTEGER NOT NULL DEFAULT 1;
  `,
  `
  CREATE TABLE project_stamps (
    project_id TEXT PRIMARY KEY,
    stamp TEXT NOT NULL
  ) WITHOUT ROWID;
  `,
  `
  ALTER TABLE users ADD COLUMN game_loader TEXT;
  ALTER TABLE users ADD COLUMN game_version TEXT;
  `,
  `
  ALTER TABLE users ADD COLUMN hide_news_badge INTEGER NOT NULL DEFAULT 0;
  `,
  `
  ALTER TABLE users ADD COLUMN server_core TEXT;
  ALTER TABLE users ADD COLUMN server_version TEXT;
  `,
  `
  CREATE TABLE shared_lists (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    used_at INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE INDEX shared_lists_used ON shared_lists(used_at);
  `,
  `
  ALTER TABLE users ADD COLUMN hide_festive INTEGER NOT NULL DEFAULT 0;
  `,
  COLLECTIONS_SCHEMA,
  `
  ALTER TABLE users ADD COLUMN mc_uuid TEXT;
  ALTER TABLE users ADD COLUMN mc_name TEXT;
  ALTER TABLE users ADD COLUMN mc_avatar_at INTEGER NOT NULL DEFAULT 0;
  `,
  `
  ALTER TABLE users ADD COLUMN own_server INTEGER;
  `,
  `
  ALTER TABLE users ADD COLUMN ghosts_caught INTEGER NOT NULL DEFAULT 0;
  `,
  `
  ALTER TABLE users ADD COLUMN ornaments_caught INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE users ADD COLUMN cookies_eaten INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE festive_pockets (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    applied INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, device_id, kind)
  ) WITHOUT ROWID;

  CREATE TABLE festive_guests (
    device_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    applied INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (device_id, kind)
  ) WITHOUT ROWID;
  `,
  `
  ALTER TABLE users ADD COLUMN xp_orbs INTEGER NOT NULL DEFAULT 0;
  `,
  `
  ALTER TABLE users RENAME COLUMN xp_orbs TO diamonds_caught;
  `,
  `
  ALTER TABLE users ADD COLUMN timezone TEXT;
  ALTER TABLE users ADD COLUMN quiet_nights INTEGER NOT NULL DEFAULT 0;
  `,
  `
  ALTER TABLE users ADD COLUMN quiet_from INTEGER NOT NULL DEFAULT 1380;
  ALTER TABLE users ADD COLUMN quiet_to INTEGER NOT NULL DEFAULT 360;
  `,
  `
  ALTER TABLE users ADD COLUMN kitten_pets INTEGER NOT NULL DEFAULT 0;
  `,
  `
  CREATE TABLE download_counts (
    day INTEGER NOT NULL,
    project_id TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (day, project_id)
  ) WITHOUT ROWID;
  `,
  `
  CREATE TABLE tool_workspaces (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    backed_up_at INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE tool_workspace_backups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    reason TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX tool_workspace_backups_user ON tool_workspace_backups (user_id, created_at DESC);
  `,
  `
  ALTER TABLE users ADD COLUMN kitten_calm INTEGER NOT NULL DEFAULT 0;
  `,
  `
  CREATE TABLE app_download_counts (
    day INTEGER NOT NULL,
    edition TEXT NOT NULL,
    platform TEXT NOT NULL,
    format TEXT NOT NULL,
    place TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (day, edition, platform, format, place)
  ) WITHOUT ROWID;
  `,
  `
  CREATE TABLE server_click_counts (
    day INTEGER NOT NULL,
    project_id TEXT NOT NULL,
    action TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (day, project_id, action)
  ) WITHOUT ROWID;
  `,
  `
  ALTER TABLE users ADD COLUMN pixel_badge INTEGER;
  `,
  `
  ALTER TABLE users ADD COLUMN discord_id TEXT;
  CREATE UNIQUE INDEX users_discord ON users(discord_id) WHERE discord_id IS NOT NULL;
  `,
  `
  ALTER TABLE users ADD COLUMN discord_notify INTEGER NOT NULL DEFAULT 0;
  `,
  `
  CREATE TABLE discord_feed_versions (
    project_id TEXT PRIMARY KEY,
    version_id TEXT NOT NULL
  ) WITHOUT ROWID;
  `,
  `
  CREATE TABLE play_hours (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hour INTEGER NOT NULL,
    kind TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (user_id, hour, kind)
  ) WITHOUT ROWID;
  CREATE INDEX play_hours_hour ON play_hours (hour);
  `,
  `
  ALTER TABLE festive_pockets ADD COLUMN at INTEGER NOT NULL DEFAULT 0;
  UPDATE festive_pockets SET at = CAST(strftime('%s', 'now') AS INTEGER) * 1000;
  `,
  `
  CREATE TABLE organization_copies (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    at INTEGER NOT NULL
  ) WITHOUT ROWID;
  `,
  `
  ALTER TABLE users ADD COLUMN update_channels TEXT;
  `,
  `
  CREATE TABLE bm_launcher_counts (
    day INTEGER NOT NULL,
    action TEXT NOT NULL,
    place TEXT NOT NULL,
    project_id TEXT NOT NULL,
    version_id TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (day, action, place, project_id, version_id)
  ) WITHOUT ROWID;
  `,
]

function migrate(db) {
  const current = db.pragma('user_version', { simple: true })
  for (let version = current; version < MIGRATIONS.length; version += 1) {
    db.transaction(() => {
      db.exec(MIGRATIONS[version])
      db.pragma(`user_version = ${version + 1}`)
    })()
  }
}

export function getDb() {
  if (!globalThis.__siteDb) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true })
    const db = new Database(DB_FILE)
    db.pragma('journal_mode = WAL')
    db.pragma('synchronous = NORMAL')
    db.pragma('foreign_keys = ON')
    db.pragma('busy_timeout = 5000')
    globalThis.__siteDb = db
  }
  if (globalThis.__siteDbVersion !== MIGRATIONS.length) {
    migrate(globalThis.__siteDb)
    globalThis.__siteDb.exec(COLLECTIONS_SCHEMA)
    globalThis.__siteDbVersion = MIGRATIONS.length
  }
  return globalThis.__siteDb
}

export function getMeta(key) {
  return getDb().prepare('SELECT value FROM meta WHERE key = ?').get(key)?.value ?? null
}

export function setMeta(key, value) {
  getDb()
    .prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value))
}
