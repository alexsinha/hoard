import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listItems } from '$lib/server/collections';
import { regalStats, type PriceRow } from '$lib/regal';

export const load: PageServerLoad = async ({ parent, url }) => {
	const { collection, fields } = await parent();
	const dateField = fields.find((f) => f.type === 'date');
	if (collection.style !== 'log' || !dateField) redirect(303, `/c/${collection.slug}`);
	const prices = ((collection.settings as { regal?: { prices?: PriceRow[] } }).regal?.prices ?? []) as PriceRow[];
	const dates = listItems(collection.id)
		.map((i) => i.data[dateField.key])
		.filter((d): d is string => typeof d === 'string');
	const years = regalStats(dates, prices);
	const want = url.searchParams.get('year');
	const year = years.find((y) => y.year === want) ?? years[years.length - 1] ?? null;
	const total = years.reduce((s, y) => ({ visits: s.visits + y.visits, saved: s.saved + y.saved }), { visits: 0, saved: 0 });
	return { years, year, total, hasPrices: prices.length > 0 };
};
