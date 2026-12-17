import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createCollection, listCollections, validateCollection } from '$lib/server/collections';
import { readCollectionPayload } from '$lib/server/forms';
import { TEMPLATES } from '$lib/templates';

export const load: PageServerLoad = () => {
	const existing = new Set(listCollections().map((c) => c.name.toLowerCase()));
	return { templates: TEMPLATES.map((t) => ({ ...t, exists: existing.has(t.name.toLowerCase()) })) };
};

export const actions: Actions = {
	template: async ({ request }) => {
		const id = String((await request.formData()).get('id'));
		const t = TEMPLATES.find((x) => x.id === id);
		if (!t) return fail(400, { error: 'Unknown template.' });
		const c = createCollection({ name: t.name, style: t.style, color: t.color, icon: t.icon, settings: t.settings, fields: t.fields });
		redirect(303, `/c/${c.slug}`);
	},
	save: async ({ request }) => {
		const input = readCollectionPayload(await request.formData());
		const problem = validateCollection(input);
		if (problem) return fail(400, { error: problem });
		const c = createCollection(input);
		redirect(303, `/c/${c.slug}`);
	}
};
