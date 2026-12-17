import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { createItem, getCollectionBySlug, listFields } from '$lib/server/collections';
import { readItemForm } from '$lib/server/forms';
import { savePhoto } from '$lib/server/photos';

export const actions: Actions = {
	save: async ({ request, params }) => {
		const collection = getCollectionBySlug(params.slug);
		if (!collection) redirect(303, '/');
		const f = await request.formData();
		const { input, error } = readItemForm(f, collection, listFields(collection.id));
		if (!input) return fail(400, { error });
		const id = createItem(collection.id, input);
		const photo = f.get('photo');
		if (photo instanceof File && photo.size > 0) {
			const err = await savePhoto(id, photo);
			if (err) redirect(303, `/c/${collection.slug}/items/${id}?photoError=${encodeURIComponent(err)}`);
		}
		redirect(303, f.get('again') ? `/c/${collection.slug}/items/new` : `/c/${collection.slug}`);
	}
};
