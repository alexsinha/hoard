import type { Cookies } from '@sveltejs/kit';

export const SESSION_COOKIE = 'hoard_session';

export function setSessionCookie(cookies: Cookies, url: URL, token: string, maxAgeSec: number) {
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: maxAgeSec
	});
}

export function clearSessionCookie(cookies: Cookies) {
	cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Only allows redirects back into this app (never to another site). */
export function safeNext(next: string | null): string {
	return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

export const TRUST_COOKIE = 'hoard_trusted';

export function setTrustCookie(cookies: Cookies, url: URL, token: string, days: number) {
	cookies.set(TRUST_COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: days * 86400 });
}
