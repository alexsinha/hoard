import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getRelease, listReleases, refreshReleases, setReleaseState } from '$lib/server/releases';
import { getSetting } from '$lib/server/settings';

export const load: PageServerLoad = ({ url }) => {
	const showDismissed = url.searchParams.get('all') === '1';
	return {
		releases: listReleases({ includeDismissed: showDismissed }),
		showDismissed,
		lastCheck: getSetting('releases_checked_at'),
		lastReport: getSetting('releases_report')
	};
};

export const actions: Actions = {
	check: async () => {
		await refreshReleases();
		return { checked: true };
	},
	state: async ({ request }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const state = String(f.get('state'));
		if (!getRelease(id) || !['new', 'dismissed'].includes(state)) return fail(400);
		setReleaseState(id, state as 'new' | 'dismissed');
	}
};
