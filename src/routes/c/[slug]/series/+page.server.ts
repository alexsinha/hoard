import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { startAddSeries } from '$lib/server/comics';
import { SourceError, limitOf, tokenFor } from '$lib/server/sources';
import { getCollectionBySlug } from '$lib/server/collections';
import * as metron from '$lib/server/sources/metron';

export const load: PageServerLoad = async ({ url, params }) => {
	const c = getCollectionBySlug(params.slug);
	const limit = c ? limitOf(c) : metron.NO_LIMIT;
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120);
	const publisher = (url.searchParams.get('publisher') ?? '').trim().slice(0, 80);
	const writer = (url.searchParams.get('writer') ?? '').trim().slice(0, 80);
	const token = tokenFor('metron');
	let results: metron.SeriesHit[] = [];
	let error = '';
	if ((q || writer) && token) {
		try {
			results = await metron.searchSeries(q, publisher, token, fetch, limit, writer);
		} catch (e) {
			error = e instanceof SourceError ? e.message : "Couldn't reach Metron. Try again in a bit.";
			if (!(e instanceof SourceError)) console.error('[hoard] series search failed', e);
		}
	}
	return { q, publisher, writer, results, error, hasKey: !!token, limit };
};

export const actions: Actions = {
	addMany: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		if (!c) return fail(404);
		const f = await request.formData();
		const ids = [...new Set(f.getAll('series').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 25);
		if (!ids.length) return fail(400, { error: 'Tick at least one series first.' });
		startAddSeries(c.id, ids, f.get('have') === 'all');
		redirect(303, `/c/${c.slug}`);
	}
};
