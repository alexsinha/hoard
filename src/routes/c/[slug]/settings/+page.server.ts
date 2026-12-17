import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { deleteCollection, getCollectionBySlug, updateCollection, validateCollection } from '$lib/server/collections';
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
	delete: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		if (!c) redirect(303, '/');
		if (String((await request.formData()).get('confirm')) !== c.name) return fail(400, { deleteError: `Type “${c.name}” to confirm.` });
		deleteCollection(c.id);
		redirect(303, '/');
	}
};

