import { getDb, type DB } from './db';

export const SECRET_KEYS = ['tmdb_token', 'metron_token', 'hardcover_token'] as const;
export type SecretKey = (typeof SECRET_KEYS)[number];

export function getSetting(key: string, db: DB = getDb()): string | null {
	const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
	return r?.value ?? null;
}

export function setSetting(key: string, value: string | null, db: DB = getDb()) {
	if (value === null || value === '') db.prepare('DELETE FROM settings WHERE key = ?').run(key);
	else db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

/** Shows the last 4 characters only, so keys are never sent back to the browser. */
export function maskedSecrets(db: DB = getDb()): Record<SecretKey, string | null> {
	const out = {} as Record<SecretKey, string | null>;
	for (const k of SECRET_KEYS) {
		const v = getSetting(k, db);
		out[k] = v ? `••••${v.slice(-4)}` : null;
	}
	return out;
}
