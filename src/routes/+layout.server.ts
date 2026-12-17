import type { LayoutServerLoad } from './$types';
import { listCollections } from '$lib/server/collections';
import { countNewReleases } from '$lib/server/releases';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	const signedIn = !!locals.user && !locals.mfaPending && locals.user.totpEnabled;
	return {
		user: signedIn ? locals.user : null,
		navCollapsed: cookies.get('hoard_nav') === 'collapsed',
		newReleases: signedIn ? countNewReleases() : 0,
		collections: signedIn ? listCollections().map((c) => ({ name: c.name, slug: c.slug, color: c.color, icon: c.icon })) : []
	};
};
