import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { changePassword, deleteOtherSessions, deleteSessionByHash, listSessions, recoveryCodesLeft } from '$lib/server/auth';
import { listBackups, runBackup } from '$lib/server/backup';
import { SECRET_KEYS, maskedSecrets, setSetting, type SecretKey } from '$lib/server/settings';

export const load: PageServerLoad = ({ locals }) => {
	const user = locals.user!;
	return {
		sessions: listSessions(user.id).map((s) => ({ ...s, current: s.id_hash === locals.sessionId })),
		codesLeft: recoveryCodesLeft(user.id),
		backups: listBackups().slice(0, 14),
		keys: maskedSecrets()
	};
};

export const actions: Actions = {
	password: async ({ request, locals }) => {
		const f = await request.formData();
		const next = String(f.get('next') ?? '');
		if (next !== String(f.get('confirm') ?? '')) return fail(400, { passwordError: "The new passwords don't match." });
		const err = await changePassword(locals.user!.id, String(f.get('current') ?? ''), next);
		if (err) return fail(400, { passwordError: err });
		deleteOtherSessions(locals.user!.id, locals.sessionId!);
		return { passwordOk: true };
	},
	revoke: async ({ request, locals }) => {
		const id = String((await request.formData()).get('id') ?? '');
		deleteSessionByHash(locals.user!.id, id);
	},
	revokeOthers: ({ locals }) => {
		deleteOtherSessions(locals.user!.id, locals.sessionId!);
	},
	keys: async ({ request }) => {
		const f = await request.formData();
		const key = String(f.get('key') ?? '') as SecretKey;
		if (!SECRET_KEYS.includes(key)) return fail(400, { keyError: 'Unknown key.' });
		const clear = f.get('clear') === '1';
		const value = String(f.get('value') ?? '').trim();
		if (!clear && (!value || value.length > 2000 || /[\r\n]/.test(value))) return fail(400, { keyError: 'Paste the key exactly as the site shows it.' });
		setSetting(key, clear ? null : value);
		return { keyOk: clear ? 'Key removed.' : 'Key saved.' };
	},
	backup: async () => {
		await runBackup();
		return { backupOk: true };
	}
};
