import { clientIp } from '$lib/server/ip';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createUser, createSession, getSetupToken, passwordProblem, safeEqual, userCount, SESSION_MAX_MS } from '$lib/server/auth';
import { setSessionCookie } from '$lib/server/cookies';

export const load: PageServerLoad = () => {
	if (userCount() > 0) redirect(303, '/login');
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		if (userCount() > 0) redirect(303, '/login');
		const f = await request.formData();
		const code = String(f.get('code') ?? '').trim();
		const username = String(f.get('username') ?? '').trim();
		const password = String(f.get('password') ?? '');
		const confirm = String(f.get('confirm') ?? '');
		if (!safeEqual(code, getSetupToken())) return fail(400, { username, error: 'That setup code is wrong. Find it in the container log.' });
		if (!/^[A-Za-z0-9._-]{3,32}$/.test(username))
			return fail(400, { username, error: 'Username: 3 to 32 letters, numbers, dots, dashes or underscores.' });
		const problem = passwordProblem(password);
		if (problem) return fail(400, { username, error: problem });
		if (password !== confirm) return fail(400, { username, error: "The two passwords don't match." });
		const user = await createUser(username, password);
		const token = createSession(user.id, { mfaPending: false, userAgent: request.headers.get('user-agent') ?? '', ip: clientIp(request, getClientAddress) });
		setSessionCookie(cookies, url, token, SESSION_MAX_MS / 1000);
		redirect(303, '/settings/two-factor');
	}
};
