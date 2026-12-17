import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import QRCode from 'qrcode';
import { beginTotpEnrollment, checkTotp, finishTotpEnrollment, pendingTotpUri, recoveryCodesLeft, totpEnabled } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.user!;
	// SvelteKit runs this load again right after the confirm action, while locals still say two-factor is off.
	// Reading the database here stops that second run from starting a new enrollment and turning it back off.
	if (totpEnabled(user.id)) return { enabled: true, codesLeft: recoveryCodesLeft(user.id), qr: null, secret: null };
	const pending = pendingTotpUri(user.id) ?? beginTotpEnrollment(user.id);
	return {
		enabled: false,
		codesLeft: 0,
		secret: pending.secret,
		qr: await QRCode.toDataURL(pending.uri, { margin: 1, width: 220, color: { dark: '#0C0E1C', light: '#FFFFFF' } })
	};
};

export const actions: Actions = {
	confirm: async ({ request, locals }) => {
		const user = locals.user!;
		if (user.totpEnabled) return fail(400, { error: 'Two-factor is already on.' });
		const code = String((await request.formData()).get('code') ?? '');
		if (!checkTotp(user.id, code)) return fail(400, { error: "That code didn't match. Check the time on your phone and try the newest code." });
		return { codes: await finishTotpEnrollment(user.id) };
	},
	regenerate: async ({ locals }) => {
		const user = locals.user!;
		if (!user.totpEnabled) return fail(400, { error: 'Turn on two-factor first.' });
		return { codes: await finishTotpEnrollment(user.id) };
	}
};
