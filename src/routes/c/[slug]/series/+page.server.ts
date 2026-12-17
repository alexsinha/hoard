import type { PageServerLoad } from './$types';
import { SourceError, limitOf, tokenFor } from '$lib/server/sources';
import { getCollectionBySlug } from '$lib/server/collections';
import * as metron from '$lib/server/sources/metron';

export const load: PageServerLoad = async ({ url, params }) => {
	const c = getCollectionBySlug(params.slug);
	const limit = c ? limitOf(c) : metron.NO_LIMIT;
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120);
	const publisher = (url.searchParams.get('publisher') ?? '').trim().slice(0, 80);
	const token = tokenFor('metron');
	let results: metron.SeriesHit[] = [];
	let error = '';
	if (q && token) {
		try {
			results = await metron.searchSeries(q, publisher, token, fetch, limit);
		} catch (e) {
			error = e instanceof SourceError ? e.message : "Couldn't reach Metron. Try again in a bit.";
			if (!(e instanceof SourceError)) console.error('[hoard] series search failed', e);
		}
	}
	return { q, publisher, results, error, hasKey: !!token, limit };
};
