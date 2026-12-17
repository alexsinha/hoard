import { getDb, type DB } from './db';
import { getCollection, getItem, listFields, listItems } from './collections';
import { fieldKey } from './collections';
import { listPhotos, savePhoto } from './photos';
import { SourceError, downloadCover, tokenFor, type Fetch } from './sources';
import * as tmdb from './sources/tmdb';
import type { Field, FieldType, Item } from '$lib/types';

/** Fields that "Fetch posters and details" fills in, added to the collection if it doesn't have them yet. */
export const MOVIE_DETAIL_FIELDS: { label: string; type: FieldType }[] = [
	{ label: 'Rated', type: 'text' },
	{ label: 'Runtime', type: 'number' },
	{ label: 'Genre', type: 'tags' },
	{ label: 'Director', type: 'text' },
	{ label: 'Studio', type: 'text' },
	{ label: 'Budget', type: 'money' },
	{ label: 'Revenue', type: 'money' }
];

const DETAILS_VERSION = 2;

export interface EnrichStatus {
	running: boolean;
	total: number;
	done: number;
	updated: number;
	notFound: string[];
	error: string | null;
	finishedAt: number | null;
}

const jobs = new Map<number, EnrichStatus>();

export const enrichStatus = (collectionId: number): EnrichStatus | null => jobs.get(collectionId) ?? null;

export function ensureDetailFields(collectionId: number, db: DB = getDb()): Field[] {
	const fields = listFields(collectionId, db);
	let pos = Math.max(-1, ...fields.map((f) => f.position)) + 1;
	const ins = db.prepare('INSERT OR IGNORE INTO fields (collection_id, key, label, type, options, position, in_list) VALUES (?,?,?,?,?,?,0)');
	for (const f of MOVIE_DETAIL_FIELDS) {
		if (fields.some((x) => x.key === fieldKey(f.label))) continue;
		ins.run(collectionId, fieldKey(f.label), f.label, f.type, '[]', pos++);
	}
	return listFields(collectionId, db);
}

/** The movie's title and a year to narrow the search: the Year field if there is one, else the visit date's year. */
function titleAndYear(item: Item, fields: Field[]): { title: string; years: (number | null)[] } {
	const titleField = fields.find((f) => f.key === 'movie' || f.key === 'title') ?? fields[0];
	const title = String(item.data[titleField?.key] ?? '').trim();
	const yearField = fields.find((f) => f.key === 'year' && f.type === 'number');
	const y = yearField ? Number(item.data[yearField.key]) : NaN;
	if (Number.isFinite(y) && y > 1880) return { title, years: [y, null] };
	const dateField = fields.find((f) => f.type === 'date');
	const d = dateField ? String(item.data[dateField.key] ?? '') : '';
	// A movie seen in a theater came out that year or the year before.
	if (/^\d{4}/.test(d)) {
		const vy = Number(d.slice(0, 4));
		return { title, years: [vy, vy - 1, null] };
	}
	return { title, years: [null] };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Finds the TMDB id for a title, preferring an exact title match, and remembers the answer. */
export async function matchMovie(title: string, years: (number | null)[], token: string, f: Fetch, db: DB = getDb()): Promise<string | null> {
	const cacheKey = `tmdb:match:${norm(title)}:${years[0] ?? ''}`;
	const hit = db.prepare('SELECT value FROM source_cache WHERE key = ?').get(cacheKey) as { value: string } | undefined;
	if (hit) return hit.value || null;
	let id: string | null = null;
	for (const y of years) {
		const results = await tmdb.search(y ? `${title} ${y}` : title, token, f);
		if (!results.length) continue;
		id = (results.find((r) => norm(r.title) === norm(title)) ?? results[0]).sourceId;
		break;
	}
	db.prepare('INSERT INTO source_cache (key, value, fetched_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, fetched_at = excluded.fetched_at').run(
		cacheKey,
		id ?? '',
		Date.now()
	);
	return id;
}

/** Fills posters and details for every item missing either. Runs in the background; poll enrichStatus. */
export function startEnrich(collectionId: number, f: Fetch = fetch, db: DB = getDb()): EnrichStatus {
	const running = jobs.get(collectionId);
	if (running?.running) return running;
	const status: EnrichStatus = { running: true, total: 0, done: 0, updated: 0, notFound: [], error: null, finishedAt: null };
	jobs.set(collectionId, status);
	const token = tokenFor('tmdb');
	if (!token) {
		Object.assign(status, { running: false, error: 'Add your TMDB key in Settings first.', finishedAt: Date.now() });
		return status;
	}
	runEnrich(collectionId, token, status, f, db)
		.catch((e) => {
			status.error = e instanceof SourceError ? e.message : 'Something went wrong talking to TMDB. Try again in a bit.';
			if (!(e instanceof SourceError)) console.error('[hoard] poster fetch failed', e);
		})
		.finally(() => {
			status.running = false;
			status.finishedAt = Date.now();
		});
	return status;
}

export async function runEnrich(collectionId: number, token: string, status: EnrichStatus, f: Fetch, db: DB = getDb()) {
	if (!getCollection(collectionId, db)) return;
	const fields = ensureDetailFields(collectionId, db);
	// _details marks entries already looked up with the current set of details, so new details get filled in once.
	const todo = listItems(collectionId, db).filter((i) => !listPhotos(i.id, db).length || i.data._details !== DETAILS_VERSION);
	status.total = todo.length;
	const details = new Map<string, tmdb.MovieDetails | null>();
	const posters = new Map<string, Buffer | null>();
	for (const item of todo) {
		const { title, years } = titleAndYear(item, fields);
		let id = item.source === 'tmdb' && item.source_id ? item.source_id : null;
		if (!id && title) id = await matchMovie(title, years, token, f, db);
		if (!id) {
			if (title && !status.notFound.includes(title)) status.notFound.push(title);
			status.done++;
			continue;
		}
		if (!details.has(id)) details.set(id, await tmdb.movieDetails(id, token, f));
		const d = details.get(id);
		if (d) {
			const fresh = getItem(item.id, db)!;
			const data = { ...fresh.data };
			const put = (k: string, v: unknown) => {
				if (v === undefined || v === null || v === '' || v === 0 || (Array.isArray(v) && !v.length)) return;
				const cur = data[k];
				if (cur === undefined || cur === null || cur === '') data[k] = v;
			};
			put('genre', d.genres);
			put('director', d.directors.join(', '));
			put('studio', d.studios.slice(0, 2).join(', '));
			put('budget', d.budget);
			put('revenue', d.revenue);
			put('rated', d.rated);
			put('runtime', d.runtime);
			data._details = DETAILS_VERSION;
			db.prepare("UPDATE items SET data = ?, source = 'tmdb', source_id = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(data), id, Date.now(), item.id);
			if (!listPhotos(item.id, db).length && d.posterUrl) {
				if (!posters.has(id)) posters.set(id, await downloadCover(d.posterUrl, f).catch(() => null));
				const buf = posters.get(id);
				if (buf) await savePhoto(item.id, buf, db);
			}
			status.updated++;
		}
		status.done++;
	}
}
