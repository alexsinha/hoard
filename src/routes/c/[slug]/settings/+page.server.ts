import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { groupOptions } from '$lib/grouping';
import { deleteCollection, listFields, getCollectionBySlug, updateCollection, validateCollection } from '$lib/server/collections';
import { readCollectionPayload } from '$lib/server/forms';
import { getDb } from '$lib/server/db';

export interface PriceRow {
	from: string;
	monthlyFee: number;
	ticketPrice: number;
}

export const actions: Actions = {
	save: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		if (!c) redirect(303, '/');
		const input = readCollectionPayload(await request.formData());
		const problem = validateCollection(input);
		if (problem) return fail(400, { error: problem });
		const updated = updateCollection(c.id, { ...input, settings: c.settings });
		redirect(303, `/c/${updated.slug}/settings?saved=1`);
	},
	prices: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		if (!c) redirect(303, '/');
		const f = await request.formData();
		const froms = f.getAll('from').map(String);
		const fees = f.getAll('monthlyFee').map(Number);
		const tickets = f.getAll('ticketPrice').map(Number);
		const prices: PriceRow[] = [];
		for (let i = 0; i < froms.length; i++) {
			if (!froms[i]) continue;
			if (!/^\d{4}-\d{2}-\d{2}$/.test(froms[i]) || !(fees[i] >= 0) || !(tickets[i] >= 0))
				return fail(400, { priceError: 'Each price needs a start date and two amounts.' });
			prices.push({ from: froms[i], monthlyFee: fees[i], ticketPrice: tickets[i] });
		}
		prices.sort((a, b) => a.from.localeCompare(b.from));
		const settings = { ...c.settings, regal: { prices } };
		getDb().prepare('UPDATE collections SET settings = ? WHERE id = ?').run(JSON.stringify(settings), c.id);
		return { pricesSaved: true };
	},
	display: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		if (!c) redirect(303, '/');
		const f = await request.formData();
		const v = String(f.get('groupBy') ?? '');
		const allowed = groupOptions(listFields(c.id)).map((o) => o.value);
		if (!allowed.includes(v)) return fail(400, { displayError: 'Pick one of the listed fields.' });
		const settings = { ...c.settings, groupBy: v, hideTitleOnImage: f.get('hideTitleOnImage') === 'on', defaultView: f.get('defaultView') === 'table' ? 'table' : 'grid' };
		getDb().prepare('UPDATE collections SET settings = ? WHERE id = ?').run(JSON.stringify(settings), c.id);
		return { displaySaved: true };
	},
	lookups: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		if (!c) redirect(303, '/');
		const f = await request.formData();
		const src = String(f.get('source') ?? '');
		const source = ['tmdb', 'metron', 'hardcover'].includes(src) ? src : null;
		const formats = f.getAll('formats').map(String).filter((x) => x === 'single' || x === 'trade');
		const follow = String(f.get('follow') ?? '')
			.split(/[\n,]/)
			.map((x) => x.trim().slice(0, 120))
			.filter(Boolean)
			.slice(0, 20);
		const seriesContains = String(f.get('seriesContains') ?? '').trim().slice(0, 80);
		const publishers = String(f.get('publishers') ?? '')
			.split(/[\n,]/)
			.map((x) => x.trim().slice(0, 80))
			.filter(Boolean)
			.slice(0, 6);
		const year = Number(f.get('sinceYear'));
		const sinceYear = Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : 0;
		const settings: Record<string, unknown> = { ...c.settings, source, formats, follow, seriesContains, publishers, sinceYear };
		if (!source) delete settings.source;
		getDb().prepare('UPDATE collections SET settings = ? WHERE id = ?').run(JSON.stringify(settings), c.id);
		return { lookupsSaved: true };
	},
	delete: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		if (!c) redirect(303, '/');
		if (String((await request.formData()).get('confirm')) !== c.name) return fail(400, { deleteError: `Type “${c.name}” to confirm.` });
		deleteCollection(c.id);
		redirect(303, '/');
	}
};

