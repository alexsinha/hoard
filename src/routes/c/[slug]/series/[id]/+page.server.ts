import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getCollectionBySlug } from '$lib/server/collections';
import { SourceError, tokenFor } from '$lib/server/sources';
import * as metron from '$lib/server/sources/metron';
import { addSeries, ownedIssueIds, startComicDetails } from '$lib/server/comics';

const seriesId = (raw: string) => {
	const id = Number(raw);
	return Number.isInteger(id) && id > 0 ? id : null;
};

export const load: PageServerLoad = async ({ params, parent }) => {
	const { collection } = await parent();
	const id = seriesId(params.id);
	const token = tokenFor('metron');
	if (!id || !token) redirect(303, `/c/${collection.slug}/series`);
	try {
		const series = await metron.seriesInfo(id, token);
		const issues = await metron.seriesIssues(id, token);
		const owned = ownedIssueIds(collection.id);
		return { series, issues: issues.map((i) => ({ ...i, inCollection: owned.has(String(i.id)) })), error: '' };
	} catch (e) {
		return { series: null, issues: [], error: e instanceof SourceError ? e.message : "Couldn't reach Metron. Try again in a bit." };
	}
};

export const actions: Actions = {
	add: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		const id = seriesId(params.id);
		const token = tokenFor('metron');
		if (!c || !id || !token) return fail(400, { error: 'Something is missing. Reload and try again.' });
		const f = await request.formData();
		const have = new Set(f.getAll('have').map(String));
		try {
			const series = await metron.seriesInfo(id, token);
			const issues = await metron.seriesIssues(id, token);
			const added = addSeries(c.id, series, issues, have);
			if (added) startComicDetails(c.id);
		} catch (e) {
			return fail(502, { error: e instanceof SourceError ? e.message : "Couldn't reach Metron. Try again in a bit." });
		}
		redirect(303, `/c/${c.slug}`);
	}
};
