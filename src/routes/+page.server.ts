import type { PageServerLoad } from './$types';
import { listCollections, listFields, recentItems } from '$lib/server/collections';
import { itemTitle } from '$lib/types';
import { listReleases } from '$lib/server/releases';

export const load: PageServerLoad = () => {
	const collections = listCollections();
	const fieldsBy = new Map(collections.map((c) => [c.id, listFields(c.id)]));
	const recent = recentItems(8).map((i) => ({
		id: i.id,
		title: itemTitle(fieldsBy.get(i.collection_id) ?? [], i),
		collectionName: i.collectionName,
		collectionSlug: i.collectionSlug,
		color: i.collectionColor,
		status: i.status
	}));
	return { tiles: collections, recent, releases: listReleases({ limit: 6 }).filter((r) => r.state === 'new') };
};
