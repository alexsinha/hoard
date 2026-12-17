import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, getDb, type DB } from './db';

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/** Detects the image type from the file's first bytes; the name and browser-sent type aren't trusted. */
export function sniffImage(buf: Buffer): { mime: string; ext: string } | null {
	if (buf.length < 12) return null;
	if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
	if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
	if (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a') return { mime: 'image/gif', ext: 'gif' };
	if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
	return null;
}

export async function savePhoto(itemId: number, file: File | Buffer, db: DB = getDb()): Promise<string | null> {
	const size = Buffer.isBuffer(file) ? file.length : (file as File).size;
	if (size > MAX_PHOTO_BYTES) return 'Photos must be under 10 MB.';
	const buf = Buffer.isBuffer(file) ? file : Buffer.from(await (file as File).arrayBuffer());
	const kind = sniffImage(buf);
	if (!kind) return 'Photos must be JPEG, PNG, GIF or WebP.';
	fs.mkdirSync(UPLOAD_DIR, { recursive: true });
	const name = `${crypto.randomBytes(16).toString('hex')}.${kind.ext}`;
	fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
	db.prepare('INSERT INTO photos (item_id, file, mime, created_at) VALUES (?,?,?,?)').run(itemId, name, kind.mime, Date.now());
	return null;
}

export function listPhotos(itemId: number, db: DB = getDb()) {
	return db.prepare('SELECT id, file FROM photos WHERE item_id = ? ORDER BY id').all(itemId) as { id: number; file: string }[];
}

export function firstPhotos(collectionId: number, db: DB = getDb()): Map<number, string> {
	const rows = db
		.prepare(
			'SELECT p.item_id, p.file FROM photos p JOIN items i ON i.id = p.item_id WHERE i.collection_id = ? ORDER BY p.id DESC'
		)
		.all(collectionId) as { item_id: number; file: string }[];
	const m = new Map<number, string>();
	for (const r of rows) m.set(r.item_id, r.file);
	return m;
}

export function deletePhoto(itemId: number, photoId: number, db: DB = getDb()) {
	const row = db.prepare('SELECT file FROM photos WHERE id = ? AND item_id = ?').get(photoId, itemId) as { file: string } | undefined;
	if (!row) return;
	db.prepare('DELETE FROM photos WHERE id = ?').run(photoId);
	fs.rmSync(path.join(UPLOAD_DIR, row.file), { force: true });
}

/** Resolves a stored file name safely (no paths), or null. */
export function photoPath(name: string): string | null {
	if (!/^[a-f0-9]{32}\.(jpg|png|gif|webp)$/.test(name)) return null;
	const p = path.join(UPLOAD_DIR, name);
	return fs.existsSync(p) ? p : null;
}
