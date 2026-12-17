import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { changePassword, deleteOtherSessions, deleteSessionByHash, listSessions, recoveryCodesLeft } from '$lib/server/auth';
import { listBackups, runBackup } from '$lib/server/backup';

export const load: PageServerLoad = ({ locals }) => {
	const user = locals.user!;
	return {
		sessions: listSessions(user.id).map((s) => ({ ...s, current: s.id_hash === locals.sessionId })),
		codesLeft: recoveryCodesLeft(user.id),
		backups: listBackups().slice(0, 14)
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
	backup: async () => {
		await runBackup();
		return { backupOk: true };
	}
};
