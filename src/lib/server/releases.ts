import { getDb, type DB } from './db';
import { listCollections } from './collections';
import { setSetting } from './settings';
import { formatsOf, limitOf, sourceFor, tokenFor, SourceError, type Fetch, type SourceResult } from './sources';
import * as metron from './sources/metron';
import * as hardcover from './sources/hardcover';
import type { Collection } from '$lib/types';

export interface Release {
	id: number;
	collection_id: number;
	source: string;
	source_id: string;
	title: string;
	format: string;
	release_date: string | null;
	cover_url: string | null;
	data: string;
	state: 'new' | 'want' | 'dismissed';
}

export const followed = (c: Collection): string[] =>
	Array.isArray(c.settings.follow) ? (c.settings.follow as unknown[]).map(String).filter(Boolean) : [];

// en-CA formats as YYYY-MM-DD in the server's time zone (TZ).
const ymd = (d: Date) => d.toLocaleDateString('en-CA');
const today = () => ymd(new Date());
const daysAgo = (n: number) => ymd(new Date(Date.now() - n * 86400_000));

export function saveReleases(collectionId: number, results: SourceResult[], db: DB = getDb()): number {
	const owned = db.prepare('SELECT 1 FROM items WHERE collection_id = ? AND source = ? AND source_id = ?');
	const ins = db.prepare(
		`INSERT INTO releases (collection_id, source, source_id, title, format, release_date, cover_url, data, created_at)
		 VALUES (?,?,?,?,?,?,?,?,?)
		 ON CONFLICT(collection_id, source, source_id) DO UPDATE SET title = excluded.title, release_date = excluded.release_date, cover_url = excluded.cover_url, data = excluded.data`
	);
	let added = 0;
	db.transaction(() => {
		for (const r of results) {
			if (owned.get(collectionId, r.source, r.sourceId)) continue;
			const info = ins.run(collectionId, r.source, r.sourceId, r.title, r.format, r.date, r.coverUrl, JSON.stringify(r.values), Date.now());
			if (info.changes && info.lastInsertRowid) added++;
		}
	})();
	return added;
}

/** Asks each followed source for upcoming releases. Returns a line per collection for the log and the page. */
export async function refreshReleases(f: Fetch = fetch, db: DB = getDb()): Promise<string[]> {
	const report: string[] = [];
	for (const c of listCollections(db)) {
		const source = sourceFor(c);
		const names = followed(c);
		if (!source || source === 'tmdb' || !names.length) continue;
		const token = tokenFor(source);
		if (!token) {
			report.push(`${c.name}: no ${source === 'metron' ? 'Metron' : 'Hardcover'} key yet.`);
			continue;
		}
		try {
			let results: SourceResult[] = [];
			if (source === 'metron') {
				for (const n of names) results.push(...(await metron.upcoming(n, daysAgo(7), token, formatsOf(c), f, limitOf(c))));
			} else {
				results = await hardcover.upcoming(names, today(), token, f);
			}
			const n = saveReleases(c.id, results, db);
			report.push(`${c.name}: ${results.length} upcoming, ${n} new.`);
		} catch (e) {
			report.push(`${c.name}: ${e instanceof SourceError ? e.message : 'check failed.'}`);
			if (!(e instanceof SourceError)) console.error('[hoard] release check failed', e);
		}
	}
	// Forget releases more than 60 days past that nobody acted on.
	db.prepare("DELETE FROM releases WHERE state != 'want' AND release_date < ?").run(daysAgo(60));
	setSetting('releases_checked_at', new Date().toISOString(), db);
	setSetting('releases_report', report.join('\n') || 'No collection watches any series yet.', db);
	return report;
}

export function listReleases(opts: { includeDismissed?: boolean; limit?: number } = {}, db: DB = getDb()) {
	return db
		.prepare(
			`SELECT r.*, c.name AS collection_name, c.slug AS collection_slug, c.color AS collection_color
			 FROM releases r JOIN collections c ON c.id = r.collection_id
			 WHERE ${opts.includeDismissed ? '1' : "r.state != 'dismissed'"} AND (r.release_date IS NULL OR r.release_date >= ?)
			 ORDER BY r.release_date IS NULL, r.release_date, r.title LIMIT ?`
		)
		.all(daysAgo(14), opts.limit ?? 500) as (Release & { collection_name: string; collection_slug: string; collection_color: string })[];
}

export function getRelease(id: number, db: DB = getDb()): Release | null {
	return (db.prepare('SELECT * FROM releases WHERE id = ?').get(id) as Release | undefined) ?? null;
}

export function setReleaseState(id: number, state: Release['state'], db: DB = getDb()) {
	db.prepare('UPDATE releases SET state = ? WHERE id = ?').run(state, id);
}

let timer: NodeJS.Timeout | null = null;
/** Checks for new releases once a day (first check ten minutes after start). */
export function scheduleReleaseChecks() {
	if (timer || process.env.NODE_ENV === 'test') return;
	const run = () => refreshReleases().then((r) => r.length && console.log('[hoard] releases:', r.join(' '))).catch((e) => console.error('[hoard] releases', e));
	setTimeout(() => {
		run();
		timer = setInterval(run, 24 * 3600 * 1000);
	}, 10 * 60 * 1000).unref();
}

export function countNewReleases(db: DB = getDb()): number {
	return (db.prepare("SELECT COUNT(*) AS n FROM releases WHERE state = 'new' AND (release_date IS NULL OR release_date >= ?)").get(daysAgo(14)) as { n: number }).n;
}
