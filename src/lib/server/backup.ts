import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, getDb } from './db';

export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
export const KEEP_BACKUPS = 14;

/** Writes a consistent copy of the database to data/backups and keeps the newest 14. */
export async function runBackup(): Promise<string> {
	fs.mkdirSync(BACKUP_DIR, { recursive: true });
	const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
	const file = path.join(BACKUP_DIR, `hoard-${stamp}.db`);
	await getDb().backup(file);
	const old = fs
		.readdirSync(BACKUP_DIR)
		.filter((f) => /^hoard-.*\.db$/.test(f))
		.sort()
		.reverse()
		.slice(KEEP_BACKUPS);
	for (const f of old) fs.rmSync(path.join(BACKUP_DIR, f), { force: true });
	return file;
}

export function listBackups(): { name: string; size: number }[] {
	if (!fs.existsSync(BACKUP_DIR)) return [];
	return fs
		.readdirSync(BACKUP_DIR)
		.filter((f) => /^hoard-.*\.db$/.test(f))
		.sort()
		.reverse()
		.map((name) => ({ name, size: fs.statSync(path.join(BACKUP_DIR, name)).size }));
}

let timer: NodeJS.Timeout | null = null;
/** Backs up once a day while the server runs (first one an hour after start). */
export function scheduleBackups() {
	if (timer || process.env.NODE_ENV === 'test') return;
	const day = 24 * 3600 * 1000;
	setTimeout(() => {
		runBackup().catch((e) => console.error('[hoard] backup failed', e));
		timer = setInterval(() => runBackup().catch((e) => console.error('[hoard] backup failed', e)), day);
	}, 3600 * 1000).unref();
}
