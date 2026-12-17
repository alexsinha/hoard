import { getSetting } from '../settings';
import * as tmdb from './tmdb';
import * as metron from './metron';
import * as hardcover from './hardcover';
import type { Collection } from '$lib/types';

export type SourceId = 'tmdb' | 'metron' | 'hardcover';

export const SOURCE_INFO: Record<SourceId, { name: string; keySetting: string; what: string }> = {
	tmdb: { name: 'TMDB', keySetting: 'tmdb_token', what: 'movies' },
	metron: { name: 'Metron', keySetting: 'metron_token', what: 'comics' },
	hardcover: { name: 'Hardcover', keySetting: 'hardcover_token', what: 'books' }
};

/** One search hit or release, in the same shape whatever database it came from. */
export interface SourceResult {
	source: SourceId;
	sourceId: string;
	title: string;
	subtitle: string;
	date: string | null; // YYYY-MM-DD
	coverUrl: string | null;
	format: string; // e.g. "Single issue", "Trade paperback", "Hardcover"
	/** Values offered to the collection, keyed by common field keys (title, movie, series, issue, author...). */
	values: Record<string, unknown>;
}

export type Fetch = typeof fetch;

export class SourceError extends Error {}

export function sourceFor(c: Collection): SourceId | null {
	const s = c.settings.source;
	return s === 'tmdb' || s === 'metron' || s === 'hardcover' ? s : null;
}

export function tokenFor(source: SourceId): string | null {
	return getSetting(SOURCE_INFO[source].keySetting);
}

export async function search(source: SourceId, q: string, c: Collection, f: Fetch = fetch): Promise<SourceResult[]> {
	const token = tokenFor(source);
	if (!token) throw new SourceError(`Add your ${SOURCE_INFO[source].name} key in Settings to search ${SOURCE_INFO[source].what}.`);
	if (source === 'tmdb') return tmdb.search(q, token, f);
	if (source === 'metron') return metron.search(q, token, formatsOf(c), f, limitOf(c));
	return hardcover.search(q, token, f);
}

/** The collection's "series must contain" text and allowed publishers. */
export function limitOf(c: Collection): metron.SeriesLimit {
	const pubs = c.settings.publishers;
	return {
		contains: typeof c.settings.seriesContains === 'string' ? c.settings.seriesContains : '',
		publishers: Array.isArray(pubs) ? pubs.map(String).filter(Boolean) : [],
		sinceYear: Number(c.settings.sinceYear) || 0
	};
}

export function formatsOf(c: Collection): metron.FormatFilter {
	const f = c.settings.formats;
	const list = Array.isArray(f) ? f : [];
	if (list.includes('single') && !list.includes('trade')) return 'single';
	if (list.includes('trade') && !list.includes('single')) return 'trade';
	return 'any';
}

/** Hosts covers may be downloaded from. Anything else is refused. */
export const COVER_HOSTS = ['image.tmdb.org', 'static.metron.cloud', 'metron.cloud', 'assets.hardcover.app', 'storage.googleapis.com'];

export async function downloadCover(url: string, f: Fetch = fetch): Promise<Buffer | null> {
	let u: URL;
	try {
		u = new URL(url);
	} catch {
		return null;
	}
	if (u.protocol !== 'https:' || !COVER_HOSTS.includes(u.hostname)) return null;
	const res = await f(u, { redirect: 'error', signal: AbortSignal.timeout(15000) });
	if (!res.ok) return null;
	const buf = Buffer.from(await res.arrayBuffer());
	return buf.length > 10 * 1024 * 1024 ? null : buf;
}
