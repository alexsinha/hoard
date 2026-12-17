import { SourceError, type Fetch, type SourceResult } from './index';

const API = 'https://api.hardcover.app/v1/graphql';

async function gql<T>(query: string, variables: Record<string, unknown>, token: string, f: Fetch): Promise<T> {
	const res = await f(API, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			authorization: token.toLowerCase().startsWith('bearer ') ? token : `Bearer ${token}`,
			'user-agent': 'Hoard (self-hosted collection tracker)'
		},
		body: JSON.stringify({ query, variables }),
		signal: AbortSignal.timeout(15000)
	});
	if (res.status === 401 || res.status === 403) throw new SourceError('Hardcover rejected the key. Check it in Settings.');
	if (res.status === 429) throw new SourceError('Hardcover says to slow down. Try again in a minute.');
	if (!res.ok) throw new SourceError(`Hardcover answered ${res.status}.`);
	const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
	if (body.errors?.length) throw new SourceError(`Hardcover: ${body.errors[0].message}`);
	return body.data as T;
}

interface SearchDoc {
	id: string | number;
	title: string;
	author_names?: string[];
	release_date?: string;
	release_year?: number;
	image?: { url?: string } | null;
	series_names?: string[];
	isbns?: string[];
}

export function docToResult(d: SearchDoc): SourceResult {
	const author = d.author_names?.join(', ') ?? '';
	return {
		source: 'hardcover',
		sourceId: String(d.id),
		title: d.title,
		subtitle: [author, d.release_year].filter(Boolean).join(' · '),
		date: d.release_date ?? (d.release_year ? `${d.release_year}-01-01` : null),
		coverUrl: d.image?.url ?? null,
		format: 'Book',
		values: { title: d.title, author: author || undefined, isbn: d.isbns?.[0], era: undefined }
	};
}

export async function search(q: string, token: string, f: Fetch = fetch): Promise<SourceResult[]> {
	const data = await gql<{ search: { results: { hits?: { document: SearchDoc }[] } | string } }>(
		`query Find($q: String!) { search(query: $q, query_type: "Book", per_page: 12, page: 1) { results } }`,
		{ q },
		token,
		f
	);
	const raw = data.search.results;
	const results = typeof raw === 'string' ? JSON.parse(raw) : raw;
	return (results.hits ?? []).map((h: { document: SearchDoc }) => docToResult(h.document));
}

interface BookRow {
	id: number;
	title: string;
	release_date: string | null;
	image: { url: string | null } | null;
	contributions: { author: { name: string } | null }[];
	book_series: { position: number | null; series: { name: string } }[];
}

export function bookToResult(b: BookRow): SourceResult {
	const author = b.contributions.map((c) => c.author?.name).filter(Boolean).join(', ');
	const series = b.book_series[0]?.series.name ?? '';
	return {
		source: 'hardcover',
		sourceId: String(b.id),
		title: b.title,
		subtitle: [author, series].filter(Boolean).join(' · '),
		date: b.release_date,
		coverUrl: b.image?.url ?? null,
		format: 'Book',
		values: { title: b.title, author: author || undefined }
	};
}

/** Books in any of the named series (exact Hardcover series names) releasing after `after`. */
export async function upcoming(seriesNames: string[], after: string, token: string, f: Fetch = fetch): Promise<SourceResult[]> {
	if (!seriesNames.length) return [];
	const data = await gql<{ books: BookRow[] }>(
		`query Upcoming($names: [String!]!, $after: date!) {
			books(
				where: { release_date: { _gt: $after }, canonical_id: { _is_null: true }, compilation: { _eq: false },
					book_series: { series: { name: { _in: $names } } } }
				order_by: { release_date: asc }
				limit: 100
			) {
				id title release_date image { url }
				contributions(limit: 3) { author { name } }
				book_series(limit: 1) { position series { name } }
			}
		}`,
		{ names: seriesNames, after },
		token,
		f
	);
	return data.books.map(bookToResult);
}

export async function details(id: string, token: string, f: Fetch = fetch): Promise<SourceResult | null> {
	if (!/^\d+$/.test(id)) return null;
	const data = await gql<{ books_by_pk: BookRow | null }>(
		`query One($id: Int!) { books_by_pk(id: $id) { id title release_date image { url } contributions(limit: 3) { author { name } } book_series(limit: 1) { position series { name } } } }`,
		{ id: Number(id) },
		token,
		f
	);
	return data.books_by_pk ? bookToResult(data.books_by_pk) : null;
}
