import { redirect, type Handle } from '@sveltejs/kit';
import { userCount, validateSession, getSetupToken } from '$lib/server/auth';
import { scheduleBackups } from '$lib/server/backup';
import { scheduleReleaseChecks } from '$lib/server/releases';

import { SESSION_COOKIE } from '$lib/server/cookies';
import { building } from '$app/environment';

// Paths anyone can open. Everything else needs a signed-in, two-factor-verified session.
const PUBLIC = ['/login', '/setup', '/health'];

if (!building) {
	scheduleBackups();
	scheduleReleaseChecks();
	if (!process.env.ORIGIN && process.env.NODE_ENV === 'production') {
		console.warn('[hoard] ORIGIN is not set. Set it to the address you open Hoard at (e.g. https://hoard.example.com), or sign-in forms will be rejected.');
	}
	if (process.env.ADDRESS_HEADER) {
		console.warn('[hoard] ADDRESS_HEADER is set; remove it. Hoard reads CF-Connecting-IP and X-Real-IP itself, and ADDRESS_HEADER breaks sign-in from your LAN.');
	}
	if (userCount() === 0) {
		console.log(`[hoard] No account yet. Open /setup and enter this setup code: ${getSetupToken()}`);
	}
}

export const handle: Handle = async ({ event, resolve }) => {
	const token = event.cookies.get(SESSION_COOKIE);
	event.locals.user = null;
	event.locals.sessionId = null;
	event.locals.mfaPending = false;
	if (token) {
		const s = validateSession(token);
		if (s) {
			event.locals.user = s.user;
			event.locals.sessionId = s.idHash;
			event.locals.mfaPending = s.mfaPending;
		} else {
			event.cookies.delete(SESSION_COOKIE, { path: '/' });
		}
	}

	const p = event.url.pathname;
	const isPublic = PUBLIC.some((x) => p === x || p.startsWith(x + '/'));
	if (!p.startsWith('/_app/')) {
		if (userCount() === 0 && !p.startsWith('/setup') && p !== '/health') redirect(303, '/setup');
		if (!isPublic) {
			if (!event.locals.user || event.locals.mfaPending) redirect(303, `/login?next=${encodeURIComponent(p + event.url.search)}`);
			// Two-factor is required: until it's set up, the only page is the setup page.
			if (!event.locals.user.totpEnabled && !p.startsWith('/settings/two-factor') && p !== '/logout') {
				redirect(303, '/settings/two-factor');
			}
		}
	}

	const response = await resolve(event);
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'same-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	if (event.url.protocol === 'https:') {
		response.headers.set('Strict-Transport-Security', 'max-age=31536000');
	}
	if ((!isPublic || p.startsWith('/login')) && !response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'no-store');
	return response;
};
