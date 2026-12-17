import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type DB = Database.Database;

/** Folder that holds the database, uploads and backups. Mounted as /data in Docker. */
export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? './data');

const MIGRATIONS: string[] = [
	// 1: users, sessions, login attempts
	`
	CREATE TABLE users (
		id INTEGER PRIMARY KEY,
		username TEXT NOT NULL UNIQUE COLLATE NOCASE,
		password_hash TEXT NOT NULL,
		totp_secret TEXT,
		totp_enabled INTEGER NOT NULL DEFAULT 0,
		recovery_codes TEXT NOT NULL DEFAULT '[]',
		created_at INTEGER NOT NULL
	);
	CREATE TABLE sessions (
		id_hash TEXT PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		mfa_pending INTEGER NOT NULL DEFAULT 0,
		created_at INTEGER NOT NULL,
		last_seen INTEGER NOT NULL,
		expires_at INTEGER NOT NULL,
		user_agent TEXT,
		ip TEXT
	);
	CREATE INDEX sessions_user ON sessions(user_id);
	CREATE TABLE login_attempts (
		id INTEGER PRIMARY KEY,
		scope TEXT NOT NULL,
		at INTEGER NOT NULL
	);
	CREATE INDEX login_attempts_scope ON login_attempts(scope, at);
	`,
	// 2: collections, fields, items, photos
	`
	CREATE TABLE collections (
		id INTEGER PRIMARY KEY,
		name TEXT NOT NULL,
		slug TEXT NOT NULL UNIQUE,
		style TEXT NOT NULL CHECK (style IN ('owned','checklist','log')),
		color TEXT NOT NULL DEFAULT '#8B7BFF',
		icon TEXT NOT NULL DEFAULT 'box',
		settings TEXT NOT NULL DEFAULT '{}',
		position INTEGER NOT NULL DEFAULT 0,
		created_at INTEGER NOT NULL
	);
	CREATE TABLE fields (
		id INTEGER PRIMARY KEY,
		collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
		key TEXT NOT NULL,
		label TEXT NOT NULL,
		type TEXT NOT NULL,
		options TEXT NOT NULL DEFAULT '[]',
		position INTEGER NOT NULL DEFAULT 0,
		UNIQUE (collection_id, key)
	);
	CREATE TABLE items (
		id INTEGER PRIMARY KEY,
		collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
		status TEXT CHECK (status IN ('have','want','missing')),
		quantity INTEGER NOT NULL DEFAULT 1,
		data TEXT NOT NULL DEFAULT '{}',
		notes TEXT NOT NULL DEFAULT '',
		import_batch TEXT,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL
	);
	CREATE INDEX items_collection ON items(collection_id);
	CREATE INDEX items_batch ON items(import_batch);
	CREATE TABLE photos (
		id INTEGER PRIMARY KEY,
		item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
		file TEXT NOT NULL,
		mime TEXT NOT NULL,
		created_at INTEGER NOT NULL
	);
	`,
	// 3: app settings (API keys), lookup links, cached source data, upcoming releases
	`
	CREATE TABLE settings (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	);
	ALTER TABLE items ADD COLUMN source TEXT;
	ALTER TABLE items ADD COLUMN source_id TEXT;
	CREATE INDEX items_source ON items(source, source_id);
	CREATE TABLE source_cache (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL,
		fetched_at INTEGER NOT NULL
	);
	CREATE TABLE releases (
		id INTEGER PRIMARY KEY,
		collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
		source TEXT NOT NULL,
		source_id TEXT NOT NULL,
		title TEXT NOT NULL,
		format TEXT NOT NULL DEFAULT '',
		release_date TEXT,
		cover_url TEXT,
		data TEXT NOT NULL DEFAULT '{}',
		state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new','want','dismissed')),
		created_at INTEGER NOT NULL,
		UNIQUE (collection_id, source, source_id)
	);
	`,
	// 4: devices you've told Hoard to trust, which skip the two-factor code (the password is still needed).
	`
	CREATE TABLE trusted_devices (
		id_hash TEXT PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		label TEXT NOT NULL DEFAULT '',
		created_at INTEGER NOT NULL,
		last_used INTEGER NOT NULL,
		expires_at INTEGER NOT NULL
	);
	`,
	// 5: fields can be left out of the table and grid and still show on the item's own page.
	`
	ALTER TABLE fields ADD COLUMN in_list INTEGER NOT NULL DEFAULT 1;
	UPDATE fields SET in_list = 0 WHERE key IN ('genre', 'director', 'studio', 'budget', 'revenue')
		AND collection_id IN (SELECT id FROM collections WHERE json_extract(settings, '$.source') = 'tmdb');
	`,
	// 6: collections get side-menu icons; the ready-made ones get theirs, the rest a dot.
	`
	UPDATE collections SET icon = CASE name
		WHEN 'Theater visits' THEN 'ticket' WHEN 'Movie collection' THEN 'disc' WHEN 'Star Wars comics' THEN 'comic'
		WHEN 'Hellboy' THEN 'flame' WHEN 'Star Wars novels' THEN 'book' WHEN 'Hard Rock pins' THEN 'guitar'
		WHEN 'Swarovski snowflakes' THEN 'snowflake' ELSE 'dot' END
	WHERE icon = 'box';
	`,
	// 7: each field picks its place on the item page; long text and comic story titles get their own row.
	`
	ALTER TABLE fields ADD COLUMN detail TEXT NOT NULL DEFAULT 'grid';
	UPDATE fields SET detail = 'row' WHERE type = 'longtext'
		OR (key = 'story_title' AND collection_id IN (SELECT id FROM collections WHERE json_extract(settings, '$.source') = 'metron'));
	`
];

export function migrate(db: DB) {
	db.pragma('foreign_keys = ON');
	const current = db.pragma('user_version', { simple: true }) as number;
	for (let v = current; v < MIGRATIONS.length; v++) {
		db.transaction(() => {
			db.exec(MIGRATIONS[v]);
			db.pragma(`user_version = ${v + 1}`);
		})();
	}
}

export function openDb(file: string): DB {
	if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
	const db = new Database(file);
	if (file !== ':memory:') db.pragma('journal_mode = WAL');
	migrate(db);
	return db;
}

let _db: DB | null = null;

/** The app's shared connection, opened on first use. */
export function getDb(): DB {
	if (!_db) _db = openDb(path.join(DATA_DIR, 'hoard.db'));
	return _db;
}

/** Tests swap in an in-memory database. */
export function setDb(db: DB) {
	_db = db;
}
