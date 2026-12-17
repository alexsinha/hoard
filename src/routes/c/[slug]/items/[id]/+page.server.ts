import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { deleteItem, getCollectionBySlug, getItem, listFields, updateItem } from '$lib/server/collections';
import { readItemForm } from '$lib/server/forms';
import { deletePhoto, listPhotos, savePhoto } from '$lib/server/photos';

function load_(slug: string, id: string) {
	const collection = getCollectionBySlug(slug);
	const item = getItem(Number(id));
	if (!collection || !item || item.collection_id !== collection.id) error(404, 'Item not found.');
	return { collection, item };
}

export const load: PageServerLoad = ({ params, url }) => {
	const { item } = load_(params.slug, params.id);
	return { item, photos: listPhotos(item.id), photoError: url.searchParams.get('photoError') };
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const { collection, item } = load_(params.slug, params.id);
		const f = await request.formData();
		const { input, error: err } = readItemForm(f, collection, listFields(collection.id));
		if (!input) return fail(400, { error: err });
		updateItem(item.id, input);
		const photo = f.get('photo');
		if (photo instanceof File && photo.size > 0) {
			const perr = await savePhoto(item.id, photo);
			if (perr) return fail(400, { error: perr });
		}
		return { saved: true };
	},
	deletePhoto: async ({ request, params }) => {
		const { item } = load_(params.slug, params.id);
		deletePhoto(item.id, Number((await request.formData()).get('photo')));
	},
	delete: ({ params }) => {
		const { collection, item } = load_(params.slug, params.id);
		for (const p of listPhotos(item.id)) deletePhoto(item.id, p.id);
		deleteItem(item.id);
		redirect(303, `/c/${collection.slug}`);
	}
};
