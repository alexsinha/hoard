import { SourceError, type Fetch, type SourceResult } from './index';
import { getDb } from '../db';

const API = 'https://metron.cloud/api';

export type FormatFilter = 'single' | 'trade' | 'any';

/** Metron's series types that are collected editions rather than single issues. */
const COLLECTED = ['trade paperback', 'hard cover', 'hardcover', 'omnibus', 'graphic novel'];
export const isCollected = (seriesType: string) => COLLECTED.includes(seriesType.trim().toLowerCase());
export const matchesFormat = (seriesType: string, want: FormatFilter) =>
	want === 'any' || (want === 'trade' ? isCollected(seriesType) : !isCollected(seriesType));

interface BaseIssue {
	id: number;
	number: string;
	issue?: string; // display name, e.g. "Hellboy (1994) #1"
	cover_date: string;
	store_date?: string | null;
	image?: string | null;
	series: { id: number; name: string; volume: number; year_began: number };
}

/** Metron accounts sign in with username and password (Basic auth); a plain token is sent as Bearer. */
export const authHeader = (token: string) =>
	token.includes(':') ? `Basic ${Buffer.from(token).toString('base64')}` : `Bearer ${token}`;

/** Pauses the background jobs use between requests, to stay under Metron's limit of 20 a minute. */
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get<T>(path: string, params: Record<string, string>, token: string, f: Fetch, patient = false): Promise<T> {
	const u = new URL(`${API}/${path}/`);
	for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
	for (let attempt = 0; ; attempt++) {
		const res = await f(u, { headers: { authorization: authHeader(token), accept: 'application/json', 'user-agent': 'Hoard/1.0' }, signal: AbortSignal.timeout(20000) });
		// Shows in the container log, to help when a search finds nothing (the login is never logged).
		console.log(`[hoard] metron ${u.pathname}${u.search} -> ${res.status}`);
		if (res.status === 401 || res.status === 403) throw new SourceError('Metron rejected the token. Check it in Settings.');
		if (res.status === 429) {
			// Background jobs wait as long as Metron asks (up to a few minutes); pages give up straight away.
			const wait = Math.min(300, Number(res.headers.get('retry-after')) || 60);
			if (patient && attempt < 3) {
				await sleep(wait * 1000);
				continue;
			}
			throw new SourceError('Metron says to slow down. Try again in a minute.');
		}
		if (res.status === 404) throw new SourceError('Metron has no record of that.');
		if (!res.ok) throw new SourceError(`Metron answered ${res.status}.`);
		return (await res.json()) as T;
	}
}

/** A series' type ("Ongoing Series", "Trade Paperback"...), cached for 30 days since it rarely changes. */
export async function seriesType(id: number, token: string, f: Fetch = fetch): Promise<string> {
	const db = getDb();
	const key = `metron:series-type:${id}`;
	const hit = db.prepare('SELECT value, fetched_at FROM source_cache WHERE key = ?').get(key) as { value: string; fetched_at: number } | undefined;
	if (hit && Date.now() - hit.fetched_at < 30 * 86400_000) return hit.value;
	const s = await get<{ series_type: { name: string } }>(`series/${id}`, {}, token, f);
	db.prepare('INSERT INTO source_cache (key, value, fetched_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, fetched_at = excluded.fetched_at').run(
		key,
		s.series_type.name,
		Date.now()
	);
	return s.series_type.name;
}

export function toResult(i: BaseIssue, type: string): SourceResult {
	const collected = isCollected(type);
	const series = `${i.series.name}${i.series.year_began ? ` (${i.series.year_began})` : ''}`;
	const num = Number(i.number);
	return {
		source: 'metron',
		sourceId: String(i.id),
		title: collected ? `${i.series.name}${i.number && i.number !== '1' ? ` Vol. ${i.number}` : ''}` : `${series} #${i.number}`,
		subtitle: [type, i.store_date ? `in stores ${i.store_date}` : `cover date ${i.cover_date}`].join(' · '),
		date: i.store_date ?? i.cover_date ?? null,
		coverUrl: i.image ?? null,
		format: collected ? 'Trade paperback' : 'Single issue',
		values: {
			title: collected ? i.series.name : `${series} #${i.number}`,
			series,
			issue: Number.isFinite(num) ? num : i.number,
			volume: collected && Number.isFinite(num) ? num : undefined,
			cover_date: i.cover_date
		}
	};
}

/** A collection's limits on which series count: names containing some text, and only some publishers. */
export interface SeriesLimit {
	contains: string;
	publishers: string[];
	/** Only series that began in or after this year (0 = any). */
	sinceYear: number;
}
export const NO_LIMIT: SeriesLimit = { contains: '', publishers: [], sinceYear: 0 };
/** Series with no known start year are let through. */
export const yearAllowed = (year: number | null | undefined, limit: SeriesLimit) => !limit.sinceYear || !year || year >= limit.sinceYear;

const lc = (s: string) => s.trim().toLowerCase();
export const nameAllowed = (name: string, limit: SeriesLimit) => !limit.contains.trim() || lc(name).includes(lc(limit.contains));
/** "Marvel" allows "Marvel" and "Marvel Comics"; an empty list allows everyone. */
export const publisherAllowed = (publisher: string, limit: SeriesLimit) =>
	!limit.publishers.length || limit.publishers.some((p) => lc(p) && (lc(publisher).includes(lc(p)) || lc(p).includes(lc(publisher)) && lc(publisher) !== ''));

async function withTypes(issues: BaseIssue[], want: FormatFilter, token: string, f: Fetch, limit: SeriesLimit = NO_LIMIT) {
	const out: SourceResult[] = [];
	for (const i of issues) {
		if (!nameAllowed(i.series.name, limit) || !yearAllowed(i.series.year_began, limit)) continue;
		let type: string;
		if (limit.publishers.length) {
			// The issue list doesn't name the publisher, so look at the (cached) series.
			const info = await seriesInfo(i.series.id, token, f);
			if (!publisherAllowed(info.publisher, limit)) continue;
			type = info.type;
		} else type = await seriesType(i.series.id, token, f);
		if (matchesFormat(type, want)) out.push(toResult(i, type));
	}
	return out;
}

/**
 * A search that is really an ID: "metron 8335" (or just "8335"), "cv 731978", "comic vine 731978",
 * or a pasted Comic Vine link. These skip the collection's format and series limits.
 */
export function parseId(q: string): { kind: 'metron' | 'cv'; id: number } | null {
	const t = q.trim();
	let m = t.match(/comicvine\.gamespot\.com\/.*?\/40(?:00|50)-(\d+)/i);
	if (m) return { kind: 'cv', id: Number(m[1]) };
	// Comic Vine writes its IDs as 4000-123 (issues) and 4050-123 (series, which it calls volumes).
	m = t.match(/^(?:(?:cv|comic\s*vine)\s*(?:id)?\s*[:#]?\s*)?40(?:00|50)-(\d+)$/i);
	if (m) return { kind: 'cv', id: Number(m[1]) };
	m = t.match(/^(?:cv|comic\s*vine)\s*(?:id)?\s*[:#]?\s*(\d+)$/i);
	if (m) return { kind: 'cv', id: Number(m[1]) };
	m = t.match(/^(?:metron|m)?\s*(?:id)?\s*[:#]?\s*(\d+)$/i);
	if (m) return { kind: 'metron', id: Number(m[1]) };
	return null;
}

async function byId(ref: { kind: 'metron' | 'cv'; id: number }, token: string, f: Fetch): Promise<SourceResult[]> {
	let issues: BaseIssue[];
	if (ref.kind === 'metron') {
		try {
			const j = await get<Omit<BaseIssue, 'series'> & { series: { id: number; name: string; volume?: number; year_began?: number } | null }>(`issue/${ref.id}`, {}, token, f);
			const sr = j.series;
			issues = sr ? [{ ...j, series: { id: sr.id, name: sr.name, volume: sr.volume ?? 1, year_began: sr.year_began ?? 0 } }] : [];
		} catch (e) {
			if (e instanceof SourceError && /no record/.test(e.message)) return [];
			throw e;
		}
	} else issues = (await get<{ results: BaseIssue[] }>('issue', { cv_id: String(ref.id) }, token, f)).results;
	const out: SourceResult[] = [];
	for (const i of issues.slice(0, 5)) out.push(toResult(i, await seriesType(i.series.id, token, f)));
	return out;
}

/** Metron creators whose names match; exact matches first, so "Charles Soule" doesn't also pull in other Charleses. */
export async function findCreators(name: string, token: string, f: Fetch = fetch): Promise<{ id: number; name: string }[]> {
	const n = name.trim();
	if (!n) return [];
	const data = await get<{ results: { id: number; name: string }[] }>('creator', { name: n }, token, f);
	const exact = data.results.filter((c) => c.name.trim().toLowerCase() === n.toLowerCase());
	return (exact.length ? exact : data.results).slice(0, 3);
}

/** Splits "Star Wars 3 by Charles Soule" into the title part and the writer. */
export function splitWriter(q: string): { title: string; writer: string } {
	const m = q.trim().match(/^(.*?)\s*\bby\s+(.+)$/i);
	return m ? { title: m[1].trim(), writer: m[2].trim() } : { title: q.trim(), writer: '' };
}

/** "Hellboy 3" looks for issue 3 of series named like Hellboy; "by Mike Mignola" limits it to one creator's work. */
export async function search(q: string, token: string, want: FormatFilter, f: Fetch = fetch, limit: SeriesLimit = NO_LIMIT): Promise<SourceResult[]> {
	const ref = parseId(q);
	if (ref) {
		const found = await byId(ref, token, f);
		// A bare number that isn't a Metron issue might be a Comic Vine one.
		if (!found.length && ref.kind === 'metron' && /^\d+$/.test(q.trim())) return byId({ kind: 'cv', id: ref.id }, token, f);
		return found;
	}
	const { title, writer } = splitWriter(q);
	const params: Record<string, string> = {};
	if (writer) {
		const creators = await findCreators(writer, token, f);
		if (!creators.length) return [];
		params.creator_id = String(creators[0].id);
	}
	const m = title.match(/^(.*?)\s*#?(\d+[A-Za-z]?)?$/);
	if ((m?.[1] || title).trim()) params.series_name = (m?.[1] || title).trim();
	if (m?.[2]) params.number = m[2];
	if (!params.series_name && !params.creator_id) return [];
	// Narrow on Metron's side too, so old runs don't fill the first page and leave nothing after filtering.
	if (limit.publishers.length === 1) params.publisher_name = limit.publishers[0];
	if (limit.sinceYear) params.cover_date_range_after = `${limit.sinceYear}-01-01`;
	const out: SourceResult[] = [];
	for (let page = 1; page <= 3 && out.length < 20; page++) {
		const data = await get<{ results: BaseIssue[]; next?: string | null }>('issue', { ...params, page: String(page) }, token, f);
		out.push(...(await withTypes(data.results.slice(0, 40), want, token, f, limit)));
		if (!data.next) break;
	}
	return out.slice(0, 20);
}

/** Issues in stores from `after` on, for series whose names contain `seriesName`, filtered by format. */
export async function upcoming(seriesName: string, after: string, token: string, want: FormatFilter, f: Fetch = fetch, limit: SeriesLimit = NO_LIMIT): Promise<SourceResult[]> {
	const issues: BaseIssue[] = [];
	let page = 1;
	for (;;) {
		const data = await get<{ results: BaseIssue[]; next: string | null }>(
			'issue',
			{ series_name: seriesName, store_date_range_after: after, page: String(page) },
			token,
			f
		);
		issues.push(...data.results);
		if (!data.next || page >= 5) break;
		page++;
	}
	return withTypes(issues, want, token, f, limit);
}

/* ---------- series and full issue details ---------- */

const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Finds the Metron issue for a series name like "Star Wars (2020)" and an issue number. The year, when given,
 * picks between volumes; without one the earliest series with that exact name wins.
 */
export async function findIssue(series: string, number: string, token: string, f: Fetch = fetch, patient = false): Promise<number | null> {
	const m = series.trim().match(/^(.*?)\s*(?:\((\d{4})\))?$/);
	const name = (m?.[1] || series).trim();
	const year = m?.[2] ? Number(m[2]) : null;
	const data = await get<{ results: BaseIssue[] }>('issue', { series_name: name, number: number.trim() }, token, f, patient);
	const hits = data.results.filter((r) => normName(r.series.name) === normName(name) && r.number.trim().toLowerCase() === number.trim().toLowerCase());
	const pick = (year ? hits.find((r) => r.series.year_began === year) : null) ?? (year ? null : hits.sort((a, b) => (a.series.year_began ?? 0) - (b.series.year_began ?? 0))[0]);
	return pick?.id ?? null;
}

export interface SeriesHit {
	id: number;
	name: string;
	yearBegan: number | null;
	issueCount: number | null;
	/** Why an ID search offered it. */
	note?: string;
}

/** Series whose names contain `q`, optionally only from one publisher. */
export async function searchSeries(q: string, publisher: string, token: string, f: Fetch = fetch, limit: SeriesLimit = NO_LIMIT, writer = ''): Promise<SeriesHit[]> {
	// An ID finds that one series, whatever the collection's limits say.
	const ref = parseId(q);
	if (ref) {
		// The ID could be a series' or one of its issues' (the Metron ID on a comic's page is the issue's),
		// so try both and offer whatever turns up.
		const out = new Map<number, SeriesHit>();
		const missing = (e: unknown) => e instanceof SourceError && /no record/.test(e.message);
		const addSeriesById = async (id: number, note: string) => {
			if (out.has(id)) return;
			const si = await seriesInfo(id, token, f);
			out.set(id, { id: si.id, name: si.displayName, yearBegan: si.yearBegan, issueCount: si.issueCount, note });
		};
		const bare = /^\d+$/.test(q.trim());
		if (ref.kind === 'metron') {
			try {
				await addSeriesById(ref.id, `Series with Metron ID ${ref.id}`);
			} catch (e) {
				if (!missing(e)) throw e;
			}
			try {
				const i = await get<{ number?: string; series?: { id: number } | null }>(`issue/${ref.id}`, {}, token, f);
				if (i.series?.id) await addSeriesById(i.series.id, `Has the issue with Metron ID ${ref.id}${i.number ? ` (#${i.number})` : ''}`);
			} catch (e) {
				if (!missing(e)) throw e;
			}
		}
		// A bare number might be a Comic Vine ID too.
		if (ref.kind === 'cv' || bare) {
			type Row = { id: number; series?: string; name?: string; year_began?: number; issue_count?: number };
			const ser = await get<{ results: Row[] }>('series', { cv_id: String(ref.id) }, token, f);
			for (const r of ser.results ?? []) if (!out.has(r.id)) out.set(r.id, { id: r.id, name: r.series ?? r.name ?? `Series ${r.id}`, yearBegan: r.year_began ?? null, issueCount: r.issue_count ?? null, note: `Series with Comic Vine ID ${ref.id}` });
			const iss = await get<{ results: BaseIssue[] }>('issue', { cv_id: String(ref.id) }, token, f);
			for (const i of (iss.results ?? []).slice(0, 3)) await addSeriesById(i.series.id, `Has the issue with Comic Vine ID ${ref.id} (#${i.number})`);
		}
		return [...out.values()];
	}
	// One search per allowed publisher (or the one picked), merged; names must hold the collection's text.
	const pubs = publisher.trim() ? [publisher.trim()] : limit.publishers.length ? limit.publishers : [''];
	type Row = { id: number; series?: string; display_name?: string; name?: string; year_began?: number; issue_count?: number };
	const rows = new Map<number, Row>();
	// Metron needs every word in the name, so "Star Wars (2015)" finds nothing; send the year as its own filter.
	const ym = q.trim().match(/^(.*?)[\s,]*\(?((?:19|20)\d\d)\)?$/);
	const name = (ym && ym[1].trim() ? ym[1] : q).replace(/[()#:,]/g, ' ').replace(/\s+/g, ' ').trim();
	const year = ym && ym[1].trim() ? ym[2] : '';
	// A writer narrows it to series they worked on (Metron counts any credit, so artists too).
	let creatorId = '';
	if (writer.trim()) {
		const creators = await findCreators(writer, token, f);
		if (!creators.length) return [];
		creatorId = String(creators[0].id);
	}
	if (!name && !creatorId) return [];
	for (const p of pubs.slice(0, 6)) {
		const params: Record<string, string> = {};
		if (name) params.name = name;
		if (creatorId) params.creator_id = creatorId;
		if (year) params.year_began = year;
		if (p) params.publisher_name = p;
		for (let page = 1; page <= 3; page++) {
			const data = await get<{ results: Row[]; next?: string | null }>('series', { ...params, page: String(page) }, token, f);
			for (const r of data.results) rows.set(r.id, r);
			if (!data.next) break;
		}
	}
	return [...rows.values()]
		.filter((r) => nameAllowed(r.series ?? r.display_name ?? r.name ?? '', limit) && yearAllowed(r.year_began, limit) && (!year || !r.year_began || r.year_began === Number(year)))
		.slice(0, 50)
		.map((r) => ({
		id: r.id,
		name: r.series ?? r.display_name ?? r.name ?? `Series ${r.id}`,
		yearBegan: r.year_began ?? null,
		issueCount: r.issue_count ?? null
	}));
}

export interface SeriesInfo {
	id: number;
	name: string;
	displayName: string;
	publisher: string;
	type: string;
	yearBegan: number | null;
	yearEnd: number | null;
	issueCount: number | null;
	desc: string;
	cvId: number | null;
	url: string | null;
}

const cacheGet = (key: string, days: number) => {
	const hit = getDb().prepare('SELECT value, fetched_at FROM source_cache WHERE key = ?').get(key) as { value: string; fetched_at: number } | undefined;
	return hit && Date.now() - hit.fetched_at < days * 86400_000 ? hit.value : null;
};
const cachePut = (key: string, value: string) =>
	getDb()
		.prepare('INSERT INTO source_cache (key, value, fetched_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, fetched_at = excluded.fetched_at')
		.run(key, value, Date.now());

/** One series' publisher, type and years; cached for a week. */
export async function seriesInfo(id: number, token: string, f: Fetch = fetch, patient = false): Promise<SeriesInfo> {
	const key = `metron:series:${id}`;
	const hit = cacheGet(key, 7);
	if (hit) return JSON.parse(hit);
	const s = await get<{
		id: number;
		name: string;
		display_name?: string;
		publisher?: { name: string } | null;
		series_type?: { name: string } | null;
		year_began?: number;
		year_end?: number | null;
		issue_count?: number;
		desc?: string;
		cv_id?: number | null;
		resource_url?: string | null;
	}>(`series/${id}`, {}, token, f, patient);
	const info: SeriesInfo = {
		id: s.id,
		name: s.name,
		displayName: s.display_name ?? `${s.name}${s.year_began ? ` (${s.year_began})` : ''}`,
		publisher: s.publisher?.name ?? '',
		type: s.series_type?.name ?? '',
		yearBegan: s.year_began ?? null,
		yearEnd: s.year_end ?? null,
		issueCount: s.issue_count ?? null,
		desc: s.desc ?? '',
		cvId: s.cv_id ?? null,
		url: s.resource_url ?? null
	};
	cachePut(key, JSON.stringify(info));
	cachePut(`metron:series-type:${id}`, info.type);
	return info;
}

export interface IssueStub {
	id: number;
	number: string;
	name: string;
	coverDate: string | null;
	storeDate: string | null;
	image: string | null;
}

type IssueRow = BaseIssue & { issue_name?: string; issue?: string };

/** Every issue in a series, in Metron's order. Checks the filter really applied, since Metron ignores unknown ones. */
export async function seriesIssues(id: number, token: string, f: Fetch = fetch, patient = false): Promise<IssueStub[]> {
	for (const param of ['series_id', 'series']) {
		const out: IssueStub[] = [];
		let ok = true;
		for (let page = 1; page <= 30; page++) {
			const data = await get<{ results: IssueRow[]; next: string | null }>('issue', { [param]: String(id), page: String(page) }, token, f, patient);
			if (data.results.some((r) => r.series?.id !== undefined && r.series.id !== id)) {
				ok = false;
				break;
			}
			for (const r of data.results)
				out.push({ id: r.id, number: r.number, name: r.issue_name ?? r.issue ?? '', coverDate: r.cover_date ?? null, storeDate: r.store_date ?? null, image: r.image ?? null });
			if (!data.next) break;
		}
		if (ok) return out;
	}
	throw new SourceError("Couldn't list that series' issues on Metron.");
}

export interface IssueDetail {
	id: number;
	values: Record<string, unknown>;
	image: string | null;
}

const WRITER_ROLES = ['writer', 'script', 'story', 'plot', 'scripter'];

/** Everything Hoard keeps about one issue, keyed by the comic fields' keys. */
export async function issueDetail(id: number, token: string, f: Fetch = fetch, patient = false): Promise<IssueDetail> {
	const j = await get<{
		id: number;
		number: string;
		publisher?: { name: string } | null;
		series?: { id: number; name: string; year_began?: number; series_type?: { name: string } } | null;
		story_titles?: unknown;
		name?: unknown;
		title?: string;
		cover_date?: string | null;
		store_date?: string | null;
		price?: string | number | null;
		upc?: string | null;
		page_count?: number | null;
		page?: number | null;
		desc?: string | null;
		credits?: { creator: string; role: { name: string }[] }[];
		cv_id?: number | null;
		resource_url?: string | null;
		image?: string | null;
	}>(`issue/${id}`, {}, token, f, patient);
	// Story titles come as `name: ["..."]`; accept the other shapes Metron and its clients have used too.
	const asTitles = (v: unknown): string[] =>
		Array.isArray(v) ? v.flatMap(asTitles) : typeof v === 'string' ? [v.trim()] : v && typeof v === 'object' && 'name' in v ? asTitles((v as { name: unknown }).name) : [];
	const titles = [...asTitles(j.story_titles), ...asTitles(j.name)].filter(Boolean);
	if (!titles.length) console.log(`[hoard] metron issue ${id}: no story title (name=${JSON.stringify(j.name ?? null).slice(0, 120)}, fields: ${Object.keys(j).join(',')})`);
	const writers = (j.credits ?? []).filter((c) => c.role?.some((r) => WRITER_ROLES.includes(r.name.toLowerCase()))).map((c) => c.creator);
	const num = Number(j.number);
	const price = j.price === null || j.price === undefined || j.price === '' ? undefined : Number(j.price);
	const series = j.series ? `${j.series.name}${j.series.year_began ? ` (${j.series.year_began})` : ''}` : undefined;
	const values: Record<string, unknown> = {
		series,
		issue: Number.isFinite(num) && j.number.trim() !== '' ? num : j.number,
		story_title: [...new Set(titles)].join('; ') || j.title || undefined,
		writer: [...new Set(writers)].join(', ') || undefined,
		cover_date: j.cover_date ?? undefined,
		store_date: j.store_date ?? undefined,
		cover_price: Number.isFinite(price) ? price : undefined,
		page_count: j.page_count ?? j.page ?? undefined,
		publisher: j.publisher?.name ?? undefined,
		summary: j.desc?.trim() || undefined,
		upc: j.upc?.trim() || undefined,
		metron_id: String(j.id),
		comic_vine_id: j.cv_id ? String(j.cv_id) : undefined,
		metron_page: j.resource_url ?? undefined,
		comic_vine_page: j.cv_id ? `https://comicvine.gamespot.com/issue/4000-${j.cv_id}/` : undefined
	};
	for (const k of Object.keys(values)) if (values[k] === undefined || values[k] === '') delete values[k];
	return { id: j.id, values, image: j.image ?? null };
}
