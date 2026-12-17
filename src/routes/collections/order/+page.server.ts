import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { moveCollection } from '$lib/server/collections';

export const load: PageServerLoad = () => redirect(303, '/');

export const actions: Actions = {
	move: async ({ request }) => {
		const f = await request.formData();
		const dir = Number(f.get('dir'));
		if (dir !== 1 && dir !== -1) return fail(400);
		moveCollection(String(f.get('slug') ?? ''), dir);
		return { moved: true };
	}
};
