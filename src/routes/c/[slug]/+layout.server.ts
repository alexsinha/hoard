import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getCollectionBySlug, listFields } from '$lib/server/collections';

export const load: LayoutServerLoad = ({ params }) => {
	const collection = getCollectionBySlug(params.slug);
	if (!collection) error(404, 'No collection by that name.');
	return { collection, fields: listFields(collection.id) };
};
