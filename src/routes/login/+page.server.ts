import { clientIp } from '$lib/server/ip';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { checkCredentials, clearFailures, createSession, isLocked, lockScopes, recordFailure, PENDING_MFA_MS, SESSION_MAX_MS } from '$lib/server/auth';
import { safeNext, setSessionCookie } from '$lib/server/cookies';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user && !locals.mfaPending) redirect(303, safeNext(url.searchParams.get('next')));
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const f = await request.formData();
		const username = String(f.get('username') ?? '').slice(0, 64);
		const password = String(f.get('password') ?? '').slice(0, 256);
		const ip = clientIp(request, getClientAddress);
		const scopes = lockScopes(username, ip);
		if (isLocked(scopes)) {
			return fail(429, { username, error: 'Too many wrong tries. Sign-in is paused for 15 minutes.' });
		}
		const user = await checkCredentials(username, password);
		if (!user) {
			recordFailure(scopes);
			return fail(400, { username, error: 'Wrong username or password.' });
		}
		const next = safeNext(url.searchParams.get('next'));
		const pending = user.totpEnabled;
		const token = createSession(user.id, { mfaPending: pending, userAgent: request.headers.get('user-agent') ?? '', ip });
		setSessionCookie(cookies, url, token, (pending ? PENDING_MFA_MS : SESSION_MAX_MS) / 1000);
		if (!pending) {
			// Only possible before two-factor is set up; the app then sends you straight to set it up.
			clearFailures(scopes);
			redirect(303, '/settings/two-factor');
		}
		redirect(303, `/login/verify?next=${encodeURIComponent(next)}`);
	}
};
