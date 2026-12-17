import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listItems } from '$lib/server/collections';
import { regalStats, type PriceRow } from '$lib/regal';
import { itemTitle } from '$lib/types';

const list = (v: unknown): string[] =>
	Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === 'string' && v.trim() ? v.split(',').map((s) => s.trim()).filter(Boolean) : [];
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export const load: PageServerLoad = async ({ parent, url }) => {
	const { collection, fields } = await parent();
	const dateField = fields.find((f) => f.type === 'date');
	if (collection.style !== 'log' || !dateField) redirect(303, `/c/${collection.slug}`);
	const timeField = fields.find((f) => f.type === 'time');
	const ratingField = fields.find((f) => f.type === 'rating');
	const has = (k: string) => fields.some((f) => f.key === k);

	const items = listItems(collection.id);
	// One row per visit with everything the charts need; charts filter by year in the browser.
	const visits = items
		.map((i) => ({
			id: i.id,
			title: itemTitle(fields, i),
			date: typeof i.data[dateField.key] === 'string' ? (i.data[dateField.key] as string) : '',
			time: timeField && typeof i.data[timeField.key] === 'string' ? (i.data[timeField.key] as string) : null,
			rating: ratingField ? num(i.data[ratingField.key]) : null,
			rated: has('rated') && typeof i.data.rated === 'string' ? i.data.rated : null,
			runtime: has('runtime') ? num(i.data.runtime) : null,
			genres: has('genre') ? list(i.data.genre) : [],
			directors: has('director') ? list(i.data.director) : [],
			studios: has('studio') ? list(i.data.studio) : [],
			theater: has('theater') && typeof i.data.theater === 'string' ? i.data.theater.trim() : ''
		}))
		.filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v.date));

	const prices = ((collection.settings as { regal?: { prices?: PriceRow[] } }).regal?.prices ?? []) as PriceRow[];
	const years = regalStats(
		visits.map((v) => v.date),
		prices
	);
	const want = url.searchParams.get('year');
	const year = years.find((y) => y.year === want) ?? years[years.length - 1] ?? null;
	const total = years.reduce((s, y) => ({ visits: s.visits + y.visits, saved: s.saved + y.saved }), { visits: 0, saved: 0 });
	const hasDetails = visits.some((v) => v.genres.length || v.directors.length || v.rated);
	return { visits, years, year, total, hasPrices: prices.length > 0, hasDetails, ratingLabel: ratingField?.label ?? 'Rating' };
};
