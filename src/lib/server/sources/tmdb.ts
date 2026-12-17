import { SourceError, type Fetch, type SourceResult } from './index';

const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/w500';

/** TMDB accepts either a v4 "read access token" (a long JWT) or a short v3 API key. */
function request(path: string, params: Record<string, string>, token: string) {
	const u = new URL(API + path);
	for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
	const headers: Record<string, string> = { accept: 'application/json' };
	if (token.startsWith('eyJ')) headers.authorization = `Bearer ${token}`;
	else u.searchParams.set('api_key', token);
	return { url: u, headers };
}

interface TmdbMovie {
	id: number;
	title: string;
	original_title?: string;
	release_date?: string;
	poster_path?: string | null;
	overview?: string;
}

export function toResult(m: TmdbMovie): SourceResult {
	const year = m.release_date ? Number(m.release_date.slice(0, 4)) : null;
	return {
		source: 'tmdb',
		sourceId: String(m.id),
		title: m.title,
		subtitle: [year, m.original_title && m.original_title !== m.title ? m.original_title : null].filter(Boolean).join(' · '),
		date: m.release_date || null,
		coverUrl: m.poster_path ? IMG + m.poster_path : null,
		format: 'Movie',
		values: { title: m.title, movie: m.title, year, release_date: m.release_date || undefined }
	};
}

export async function search(q: string, token: string, f: Fetch = fetch): Promise<SourceResult[]> {
	// "Alien 1979" searches for Alien released in 1979.
	const m = q.trim().match(/^(.*?)(?:\s+\(?((?:19|20)\d{2})\)?)?$/);
	const params: Record<string, string> = { query: (m?.[1] || q).trim(), include_adult: 'false' };
	if (m?.[2]) params.year = m[2];
	const { url, headers } = request('/search/movie', params, token);
	const res = await f(url, { headers, signal: AbortSignal.timeout(10000) });
	if (res.status === 401) throw new SourceError('TMDB rejected the key. Check it in Settings.');
	if (!res.ok) throw new SourceError(`TMDB answered ${res.status}.`);
	const data = (await res.json()) as { results: TmdbMovie[] };
	return data.results.slice(0, 12).map(toResult);
}

export async function details(id: string, token: string, f: Fetch = fetch): Promise<SourceResult | null> {
	if (!/^\d+$/.test(id)) return null;
	const { url, headers } = request(`/movie/${id}`, {}, token);
	const res = await f(url, { headers, signal: AbortSignal.timeout(10000) });
	if (!res.ok) return null;
	return toResult((await res.json()) as TmdbMovie);
}

export interface MovieDetails {
	id: string;
	title: string;
	posterUrl: string | null;
	genres: string[];
	directors: string[];
	studios: string[];
	budget: number;
	revenue: number;
	/** US film rating, e.g. PG-13. */
	rated: string | null;
	runtime: number | null;
}

/** Genre, director, studio, budget and revenue for one movie (one request, with credits appended). */
export async function movieDetails(id: string, token: string, f: Fetch = fetch): Promise<MovieDetails | null> {
	if (!/^\d+$/.test(id)) return null;
	const { url, headers } = request(`/movie/${id}`, { append_to_response: 'credits,release_dates' }, token);
	const res = await f(url, { headers, signal: AbortSignal.timeout(10000) });
	if (res.status === 401) throw new SourceError('TMDB rejected the key. Check it in Settings.');
	if (res.status === 429) throw new SourceError('TMDB says to slow down. Try again in a minute.');
	if (!res.ok) return null;
	const m = (await res.json()) as TmdbMovie & {
		genres?: { name: string }[];
		production_companies?: { name: string }[];
		budget?: number;
		revenue?: number;
		credits?: { crew?: { job: string; name: string }[] };
		runtime?: number | null;
		release_dates?: { results?: { iso_3166_1: string; release_dates: { certification: string; type: number }[] }[] };
	};
	const us = (m.release_dates?.results ?? []).find((r) => r.iso_3166_1 === 'US')?.release_dates ?? [];
	// Prefer the theatrical release's rating (type 3), then any US rating.
	const rated = (us.find((d) => d.type === 3 && d.certification) ?? us.find((d) => d.certification))?.certification?.trim() || null;
	return {
		id: String(m.id),
		title: m.title,
		posterUrl: m.poster_path ? IMG + m.poster_path : null,
		genres: (m.genres ?? []).map((g) => g.name),
		directors: (m.credits?.crew ?? []).filter((c) => c.job === 'Director').map((c) => c.name),
		studios: (m.production_companies ?? []).map((c) => c.name),
		budget: m.budget ?? 0,
		revenue: m.revenue ?? 0,
		rated,
		runtime: m.runtime || null
	};
}
