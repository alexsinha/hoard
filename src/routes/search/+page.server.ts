import type { PageServerLoad } from './$types';
import { listCollections, listFields, searchItems } from '$lib/server/collections';
import { itemTitle } from '$lib/types';

export const load: PageServerLoad = ({ url }) => {
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
	if (!q) return { q, results: [] };
	const fieldsBy = new Map(listCollections().map((c) => [c.id, listFields(c.id)]));
	const results = searchItems(q).map((i) => ({
		id: i.id,
		title: itemTitle(fieldsBy.get(i.collection_id) ?? [], i),
		status: i.status,
		collectionName: i.collectionName,
		collectionSlug: i.collectionSlug,
		color: i.collectionColor
	}));
	return { q, results };
};
