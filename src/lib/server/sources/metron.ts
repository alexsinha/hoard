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

async function get<T>(path: string, params: Record<string, string>, token: string, f: Fetch): Promise<T> {
	const u = new URL(`${API}/${path}/`);
	for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
	const res = await f(u, { headers: { authorization: authHeader(token), accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
	if (res.status === 401 || res.status === 403) throw new SourceError('Metron rejected the token. Check it in Settings.');
	if (res.status === 429) throw new SourceError('Metron says to slow down. Try again in a minute.');
	if (!res.ok) throw new SourceError(`Metron answered ${res.status}.`);
	return (await res.json()) as T;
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

async function withTypes(issues: BaseIssue[], want: FormatFilter, token: string, f: Fetch) {
	const out: SourceResult[] = [];
	for (const i of issues) {
		const type = await seriesType(i.series.id, token, f);
		if (matchesFormat(type, want)) out.push(toResult(i, type));
	}
	return out;
}

/** "Hellboy 3" looks for issue 3 of series named like Hellboy. */
export async function search(q: string, token: string, want: FormatFilter, f: Fetch = fetch): Promise<SourceResult[]> {
	const m = q.trim().match(/^(.*?)\s*#?(\d+[A-Za-z]?)?$/);
	const params: Record<string, string> = { series_name: (m?.[1] || q).trim() };
	if (m?.[2]) params.number = m[2];
	const data = await get<{ results: BaseIssue[] }>('issue', params, token, f);
	return withTypes(data.results.slice(0, 20), want, token, f);
}

/** Issues in stores from `after` on, for series whose names contain `seriesName`, filtered by format. */
export async function upcoming(seriesName: string, after: string, token: string, want: FormatFilter, f: Fetch = fetch): Promise<SourceResult[]> {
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
	return withTypes(issues, want, token, f);
}
