import { getDb, type DB } from './db';
import { createItem, fieldKey, getCollection, getItem, listFields, listItems } from './collections';
import { listPhotos, savePhoto } from './photos';
import { SourceError, downloadCover, tokenFor, type Fetch } from './sources';
import * as metron from './sources/metron';
import { failJob, startJob, type JobStatus } from './jobs';
import type { FieldType } from '$lib/types';

/** Fields every comic collection gets from Metron. Only the first few show in the table at first. */
export const COMIC_FIELDS: { label: string; type: FieldType; inList: boolean }[] = [
	{ label: 'Series', type: 'text', inList: true },
	{ label: 'Issue', type: 'text', inList: true },
	{ label: 'Story title', type: 'text', inList: true },
	{ label: 'Writer', type: 'text', inList: false },
	{ label: 'Cover date', type: 'date', inList: true },
	{ label: 'Store date', type: 'date', inList: false },
	{ label: 'Cover price', type: 'money', inList: false },
	{ label: 'Page count', type: 'number', inList: false },
	{ label: 'Publisher', type: 'text', inList: false },
	{ label: 'Summary', type: 'longtext', inList: false },
	{ label: 'UPC', type: 'text', inList: false },
	{ label: 'Metron ID', type: 'text', inList: false },
	{ label: 'Comic Vine ID', type: 'text', inList: false },
	{ label: 'Metron page', type: 'url', inList: false },
	{ label: 'Comic Vine page', type: 'url', inList: false }
];

/** Bump when Metron details gain new fields, so existing issues are filled in once more. */
const DETAILS_VERSION = 2;

export function ensureComicFields(collectionId: number, db: DB = getDb()) {
	const fields = listFields(collectionId, db);
	let pos = Math.max(-1, ...fields.map((f) => f.position)) + 1;
	const ins = db.prepare('INSERT OR IGNORE INTO fields (collection_id, key, label, type, options, position, in_list, detail) VALUES (?,?,?,?,?,?,?,?)');
	for (const f of COMIC_FIELDS) {
		if (fields.some((x) => x.key === fieldKey(f.label))) continue;
		ins.run(collectionId, fieldKey(f.label), f.label, f.type, '[]', pos++, f.inList ? 1 : 0, f.type === 'longtext' || f.label === 'Story title' ? 'row' : 'grid');
	}
	// Issue numbers aren't always numbers ("1.MU", "½"), so the field holds text; it still sorts 1, 2, 10.
	db.prepare("UPDATE fields SET type = 'text' WHERE collection_id = ? AND key = 'issue' AND type = 'number'").run(collectionId);
}

/** Metron issue ids already in the collection. */
export function ownedIssueIds(collectionId: number, db: DB = getDb()): Set<string> {
	const rows = db.prepare("SELECT source_id FROM items WHERE collection_id = ? AND source = 'metron' AND source_id IS NOT NULL").all(collectionId) as { source_id: string }[];
	return new Set(rows.map((r) => r.source_id));
}

const issueValue = (n: string) => {
	const x = Number(n);
	return Number.isFinite(x) && n.trim() !== '' ? x : n;
};

/**
 * Adds every issue of a series that isn't in the collection yet. Issues in `have` are marked have, the rest
 * missing (checklists) so the gaps show. Returns how many were added; details are filled in afterwards.
 */
export function addSeries(
	collectionId: number,
	series: metron.SeriesInfo,
	issues: metron.IssueStub[],
	have: Set<string>,
	db: DB = getDb()
): number {
	const c = getCollection(collectionId, db);
	if (!c) return 0;
	ensureComicFields(collectionId, db);
	const owned = ownedIssueIds(collectionId, db);
	let added = 0;
	db.transaction(() => {
		for (const i of issues) {
			if (owned.has(String(i.id))) continue;
			const isHave = have.has(String(i.id));
			const status = c.style === 'log' ? null : isHave ? 'have' : c.style === 'owned' ? 'have' : 'missing';
			if (c.style === 'owned' && !isHave) continue; // an "owned" list only holds what you have
			const data: Record<string, unknown> = {
				series: series.displayName,
				issue: issueValue(i.number),
				cover_date: i.coverDate ?? undefined,
				store_date: i.storeDate ?? undefined,
				publisher: series.publisher || undefined,
				metron_id: String(i.id)
			};
			for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
			createItem(collectionId, { status, quantity: status === 'missing' ? 0 : 1, data, notes: '', source: 'metron', sourceId: String(i.id) }, db);
			added++;
		}
	})();
	return added;
}

/** Fills in writer, prices, pages, UPC, summary, IDs, links and covers for Metron issues in the collection. */
export function startComicDetails(collectionId: number, f: Fetch = fetch, db: DB = getDb()): JobStatus {
	const label = 'Fetching covers and details from Metron';
	const token = tokenFor('metron');
	if (!token) return failJob(collectionId, label, 'Add your Metron login in Settings first.');
	return startJob(collectionId, label, (s) => runComicDetails(collectionId, token, s, f, db));
}

export async function runComicDetails(collectionId: number, token: string, status: JobStatus, f: Fetch, db: DB = getDb(), pauseMs = 3200) {
	ensureComicFields(collectionId, db);
	const todo = listItems(collectionId, db).filter((i) => i.data._details !== DETAILS_VERSION || !listPhotos(i.id, db).length);
	status.total = todo.length;
	let first = true;
	// Metron allows about 20 requests a minute, so the job paces itself.
	const pace = async () => {
		if (!first) await metron.sleep(pauseMs);
		first = false;
	};
	for (const item of todo) {
		let id = item.source === 'metron' && item.source_id ? Number(item.source_id) : null;
		if (!id) {
			// Entered by hand or imported: match on series and issue number.
			const series = String(item.data.series ?? '').trim();
			const number = String(item.data.issue ?? '').trim();
			const label = series && number ? `${series} #${number}` : series || `Item ${item.id}`;
			if (series && number) {
				await pace();
				id = await metron.findIssue(series, number, token, f, true);
			}
			if (!id) {
				status.notFound.push(label);
				status.done++;
				continue;
			}
			db.prepare("UPDATE items SET source = 'metron', source_id = ? WHERE id = ?").run(String(id), item.id);
		}
		await pace();
		const d = await metron.issueDetail(id, token, f, true);
		const fresh = getItem(item.id, db)!;
		const data = { ...fresh.data };
		for (const [k, v] of Object.entries(d.values)) {
			const cur = data[k];
			// Your own edits win; Metron fills blanks and keeps its IDs and links current.
			if (cur === undefined || cur === null || cur === '' || ['metron_id', 'comic_vine_id', 'metron_page', 'comic_vine_page'].includes(k)) data[k] = v;
		}
		data._details = DETAILS_VERSION;
		db.prepare('UPDATE items SET data = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(data), Date.now(), item.id);
		if (d.image && !listPhotos(item.id, db).length) {
			const buf = await downloadCover(d.image, f).catch(() => null);
			if (buf) await savePhoto(item.id, buf, db);
		}
		status.updated++;
		status.done++;
	}
}

/**
 * Adds several Metron series in the background, every issue marked missing (or all as have), then
 * fills in covers and details for them as one job.
 */
export function startAddSeries(collectionId: number, ids: number[], haveAll: boolean, f: Fetch = fetch, db: DB = getDb(), pauseMs = 3200): JobStatus {
	const label = `Adding ${ids.length} series from Metron`;
	const token = tokenFor('metron');
	if (!token) return failJob(collectionId, label, 'Add your Metron login in Settings first.');
	return startJob(collectionId, label, async (s) => {
		s.total = ids.length;
		let added = 0;
		for (const [n, id] of ids.entries()) {
			if (n) await metron.sleep(pauseMs);
			try {
				const series = await metron.seriesInfo(id, token, f, true);
				const issues = await metron.seriesIssues(id, token, f, true);
				const have = new Set(haveAll ? issues.map((i) => String(i.id)) : []);
				const k = addSeries(collectionId, series, issues, have, db);
				added += k;
				if (k) s.updated++;
			} catch (e) {
				if (!(e instanceof SourceError)) throw e;
				s.notFound.push(`Series ${id}: ${e.message}`);
			}
			s.done++;
		}
		if (!added) return;
		// Then covers and details for the new issues, shown as the same job.
		s.label = `Added ${ids.length} series; fetching covers and details from Metron`;
		Object.assign(s, { total: 0, done: 0, updated: 0 });
		await runComicDetails(collectionId, token, s, f, db, pauseMs);
	});
}
