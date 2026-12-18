import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { changeQuantity, deleteItem, getCollectionBySlug, getItem, listFields, listItems, setItemStatus } from '$lib/server/collections';
import { deletePhoto, listPhotos } from '$lib/server/photos';
import { firstPhotos } from '$lib/server/photos';
import { getDb } from '$lib/server/db';
import { startEnrich } from '$lib/server/enrich';
import { startComicDetails } from '$lib/server/comics';
import { jobStatus } from '$lib/server/jobs';
import { compareGroups, facetValues, groupKeys, groupSpec } from '$lib/grouping';
import { STATUSES, formatValue, itemTitle, type Status } from '$lib/types';

// Relative column widths, so every group's table lines up with the others.
// Fields you can pick a value from to narrow the list, e.g. one writer.
const FACET_KEYS = ['writer', 'author', 'artist', 'publisher', 'director', 'studio', 'genre'];
const COLUMN_WEIGHT: Record<string, number> = { text: 2, longtext: 3, number: 1, money: 1.2, date: 1.3, time: 0.8, rating: 0.8, boolean: 0.8, select: 1.2, tags: 2, url: 2 };

export const load: PageServerLoad = async ({ parent, url }) => {
	const { collection, fields } = await parent();
	const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
	const status = url.searchParams.get('status') ?? 'all';
	const dateField = fields.find((f) => f.type === 'date');
	const hasIssue = fields[0]?.key === 'series' && fields.some((f) => f.key === 'issue');
	const defaultSort = collection.style === 'log' && dateField ? `-${dateField.key}` : hasIssue ? 'issue' : fields[0] ? fields[0].key : 'id';
	const sort = url.searchParams.get('sort') ?? defaultSort;
	const savedView = collection.settings.defaultView;
	const view = url.searchParams.get('view') ?? (savedView === 'grid' || savedView === 'table' ? savedView : collection.style === 'log' ? 'table' : 'grid');

	const all = listItems(collection.id);
	const photos = firstPhotos(collection.id);
	const counts = { all: all.length, have: 0, want: 0, missing: 0 } as Record<string, number>;
	for (const i of all) if (i.status) counts[i.status]++;

	let items = all.filter((i) => status === 'all' || i.status === status);
	if (q) items = items.filter((i) => (JSON.stringify(i.data) + ' ' + i.notes).toLowerCase().includes(q));

	// Pick-lists for people and the like, built from what's in the collection, and any picks made.
	const facets = fields
		.filter((f) => FACET_KEYS.includes(f.key) && (f.type === 'text' || f.type === 'tags' || f.type === 'select'))
		.map((f) => {
			const n = new Map<string, number>();
			for (const i of all) for (const v of facetValues(i.data[f.key])) n.set(v, (n.get(v) ?? 0) + 1);
			const picked = (url.searchParams.get(`by_${f.key}`) ?? '').trim();
			return { key: f.key, label: f.label, picked, values: [...n.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([value, count]) => ({ value, count })) };
		})
		.filter((f) => f.values.length);
	for (const f of facets)
		if (f.picked) items = items.filter((i) => facetValues(i.data[f.key]).some((v) => v.toLowerCase() === f.picked.toLowerCase()));

	const desc = sort.startsWith('-');
	const key = sort.replace(/^-/, '');
	const sortField = fields.find((f) => f.key === key);
	items.sort((a, b) => {
		const av = sortField ? a.data[key] : key === 'quantity' ? a.quantity : a.id;
		const bv = sortField ? b.data[key] : key === 'quantity' ? b.quantity : b.id;
		if (av === undefined || av === null || av === '') return 1;
		if (bv === undefined || bv === null || bv === '') return -1;
		const c = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv), undefined, { numeric: true });
		return desc ? -c : c;
	});

	// Columns for the table and grid; hidden fields still show on the item's own page.
	const listed = fields.filter((f, n) => n === 0 || f.inList);

	// Collapsible groups, as set in the collection's settings. The sort above applies inside each group.
	const spec = groupSpec(collection, fields);
	const keysOf = new Map(items.map((i) => [i.id, spec ? groupKeys(spec, i.data[spec.field.key]) : []]));
	if (spec) {
		// Date groups run newest first unless you sort that date oldest first.
		const desc = spec.mode !== 'value' && sort !== spec.field.key;
		items.sort((a, b) => compareGroups(keysOf.get(a.id)!, keysOf.get(b.id)!, desc));
	}

	// Per-year counts for logs with a date field.
	let years: { year: string; n: number; avg: number | null }[] = [];
	if (collection.style === 'log' && dateField) {
		const ratingField = fields.find((f) => f.type === 'rating');
		const m = new Map<string, { n: number; sum: number; rated: number }>();
		for (const i of all) {
			const d = i.data[dateField.key];
			if (typeof d !== 'string') continue;
			const y = d.slice(0, 4);
			const e = m.get(y) ?? { n: 0, sum: 0, rated: 0 };
			e.n++;
			const r = ratingField ? i.data[ratingField.key] : undefined;
			if (typeof r === 'number') (e.sum += r), e.rated++;
			m.set(y, e);
		}
		years = [...m.entries()].sort().map(([year, e]) => ({ year, n: e.n, avg: e.rated ? Math.round((e.sum / e.rated) * 10) / 10 : null }));
	}

	return {
		view,
		sort,
		q,
		status,
		counts,
		years,
		total: all.length,
		hasPhotos: photos.size > 0,
		rows: items.slice(0, 2000).map((i) => ({
			id: i.id,
			title: itemTitle(fields, i),
			status: i.status,
			quantity: i.quantity,
			photo: photos.get(i.id) ?? null,
			groups: keysOf.get(i.id) ?? [],
			cells: listed.map((f) => formatValue(f.type, i.data[f.key]))
		})),
		truncated: items.length > 2000,
		// Logs sorted by date are shown in collapsible year and month groups.
		columns: listed.map((f, n) => ({ label: f.label, weight: n === 0 ? 3 : COLUMN_WEIGHT[f.type] })),
		grouped: !!spec,
		facets,
		// Groups by a plain value (like series) can be deleted as a whole.
		groupDeletable: spec?.mode === 'value',
		groupLabel: spec?.field.label ?? '',
		canEnrich: collection.settings.source === 'tmdb',
		isComics: collection.settings.source === 'metron',
		enrich: jobStatus(collection.id),
		noun: collection.settings.source === 'tmdb' ? ['movie', 'movies'] : ['item', 'items']
	};
};

export const actions: Actions = {
	deleteGroup: async ({ request, params }) => {
		const collection = getCollectionBySlug(params.slug);
		if (!collection) return fail(404);
		const group = String((await request.formData()).get('group') ?? '');
		const spec = groupSpec(collection, listFields(collection.id));
		if (!group || spec?.mode !== 'value') return fail(400);
		let n = 0;
		for (const i of listItems(collection.id)) {
			if (groupKeys(spec, i.data[spec.field.key])[0]?.key !== group) continue;
			for (const p of listPhotos(i.id)) deletePhoto(i.id, p.id);
			deleteItem(i.id);
			n++;
		}
		return { deletedGroup: n };
	},
	comicDetails: async ({ params }) => {
		const collection = getCollectionBySlug(params.slug);
		if (!collection) return fail(404);
		startComicDetails(collection.id);
	},
	enrich: async ({ params }) => {
		const collection = getCollectionBySlug(params.slug);
		if (!collection) return fail(404);
		startEnrich(collection.id);
	},
	status: async ({ request, params }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const s = String(f.get('status'));
		const collection = getCollectionBySlug(params.slug);
		const item = getItem(id);
		if (!collection || !item || item.collection_id !== collection.id) return fail(404);
		if (!STATUSES.includes(s as Status)) return fail(400);
		// Marking something missing means you have none of it.
		setItemStatus(id, s as Status);
		if (s === 'missing' && item.quantity > 0) changeQuantityTo(id, 0);
		if (s === 'have' && item.quantity === 0) changeQuantityTo(id, 1);
	},
	quantity: async ({ request, params }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const collection = getCollectionBySlug(params.slug);
		const item = getItem(id);
		if (!collection || !item || item.collection_id !== collection.id) return fail(404);
		changeQuantity(id, Number(f.get('delta')) >= 0 ? 1 : -1);
	}
};

function changeQuantityTo(id: number, q: number) {
	getDb().prepare('UPDATE items SET quantity = ? WHERE id = ?').run(q, id);
}

