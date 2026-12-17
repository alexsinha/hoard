import { clientIp } from '$lib/server/ip';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { checkTotp, clearFailures, completeMfa, trustDevice, TRUST_DAYS, isLocked, lockScopes, recordFailure, useRecoveryCode, SESSION_MAX_MS } from '$lib/server/auth';
import { SESSION_COOKIE, safeNext, setSessionCookie, setTrustCookie } from '$lib/server/cookies';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	if (!locals.mfaPending) redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ request, locals, cookies, url, getClientAddress }) => {
		if (!locals.user || !locals.mfaPending || !locals.sessionId) redirect(303, '/login');
		const f = await request.formData();
		const code = String(f.get('code') ?? '').slice(0, 32);
		const recovery = f.get('mode') === 'recovery';
		const scopes = lockScopes(locals.user.username, clientIp(request, getClientAddress));
		if (isLocked(scopes)) return fail(429, { recovery, error: 'Too many wrong tries. Sign-in is paused for 15 minutes.' });
		const ok = recovery ? useRecoveryCode(locals.user.id, code) : checkTotp(locals.user.id, code);
		if (!ok) {
			recordFailure(scopes);
			return fail(400, { recovery, error: recovery ? "That recovery code didn't work." : "That code didn't work. Codes change every 30 seconds." });
		}
		clearFailures(scopes);
		completeMfa(locals.sessionId);
		if (f.get('remember') === 'on') {
			setTrustCookie(cookies, url, trustDevice(locals.user.id, request.headers.get('user-agent') ?? ''), TRUST_DAYS);
		}
		const token = cookies.get(SESSION_COOKIE)!;
		setSessionCookie(cookies, url, token, SESSION_MAX_MS / 1000);
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};
