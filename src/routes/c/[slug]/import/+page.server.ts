import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { getCollectionBySlug, listFields, undoImport } from '$lib/server/collections';
import {
	buildPreview,
	commitImport,
	dropSheets,
	guessColumns,
	loadSheets,
	readWorkbook,
	stashSheets,
	type ImportPlan,
	type Sheet,
	type Target
} from '$lib/server/import';
import type { Status } from '$lib/types';

const preview = (v: unknown) =>
	v instanceof Date ? v.toISOString().slice(0, 16).replace('T', ' ').replace(' 00:00', '') : v === null || v === undefined ? '' : String(v).slice(0, 60);

function summary(sheets: Sheet[]) {
	return sheets.map((s) => ({ name: s.name, headers: s.headers, rowCount: s.rows.length, sample: s.rows.slice(0, 3).map((r) => r.map(preview)) }));
}

function readPlan(f: FormData, headers: string[]): ImportPlan {
	const columns: Record<string, Target> = {};
	headers.forEach((h, i) => {
		const v = String(f.get(`col_${i}`) ?? 'ignore');
		if (v.startsWith('field:')) columns[h] = { kind: 'field', key: v.slice(6) };
		else if (v === 'status' || v === 'quantity' || v === 'notes') columns[h] = { kind: v };
		else columns[h] = { kind: 'ignore' };
	});
	const ds = String(f.get('defaultStatus') ?? '');
	return {
		sheets: f.getAll('sheet').map(String),
		columns,
		mode: f.get('mode') === 'update' ? 'update' : 'add',
		matchKey: String(f.get('matchKey') ?? '') || undefined,
		defaultStatus: ['have', 'want', 'missing'].includes(ds) ? (ds as Status) : undefined
	};
}

const unionHeaders = (sheets: Sheet[], names?: string[]) => [
	...new Set(sheets.filter((s) => !names || names.includes(s.name)).flatMap((s) => s.headers))
];

export const actions: Actions = {
	upload: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug);
		if (!c) redirect(303, '/');
		const file = (await request.formData()).get('file');
		if (!(file instanceof File) || file.size === 0) return fail(400, { error: 'Choose a file first.' });
		let sheets: Sheet[];
		try {
			sheets = await readWorkbook(Buffer.from(await file.arrayBuffer()), file.name);
		} catch (e) {
			return fail(400, { error: e instanceof Error ? e.message : "Couldn't read that file." });
		}
		if (!sheets.length) return fail(400, { error: 'That file has no rows.' });
		const token = stashSheets(sheets);
		const headers = unionHeaders(sheets);
		const guess = guessColumns(headers, listFields(c.id));
		return { step: 'map' as const, token, fileName: file.name, sheets: summary(sheets), headers, guess };
	},
	preview: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug)!;
		const f = await request.formData();
		const token = String(f.get('token'));
		const sheets = loadSheets(token);
		if (!sheets) return fail(400, { error: 'That upload expired. Please upload the file again.' });
		const headers = unionHeaders(sheets);
		const plan = readPlan(f, headers);
		if (!plan.sheets.length) return fail(400, { error: 'Pick at least one sheet.' });
		const rows = buildPreview(c.id, sheets, plan);
		const fields = listFields(c.id);
		return {
			step: 'preview' as const,
			token,
			plan,
			headers,
			sheets: summary(sheets),
			fileName: String(f.get('fileName') ?? ''),
			total: rows.length,
			matched: rows.filter((r) => r.matchId).length,
			problems: rows.filter((r) => r.problems.length).slice(0, 50).map((r) => ({ sheet: r.sheet, row: r.rowNumber, problems: r.problems })),
			problemCount: rows.filter((r) => r.problems.length).length,
			sample: rows.slice(0, 12).map((r) => ({
				status: r.status,
				quantity: r.quantity,
				matched: !!r.matchId,
				cells: fields.map((fl) => preview(r.data[fl.key]))
			}))
		};
	},
	commit: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug)!;
		const f = await request.formData();
		const token = String(f.get('token'));
		const sheets = loadSheets(token);
		if (!sheets) return fail(400, { error: 'That upload expired. Please upload the file again.' });
		const plan = readPlan(f, unionHeaders(sheets));
		const result = commitImport(c.id, buildPreview(c.id, sheets, plan));
		dropSheets(token);
		return { step: 'done' as const, ...result };
	},
	undo: async ({ request, params }) => {
		const c = getCollectionBySlug(params.slug)!;
		const batch = String((await request.formData()).get('batch'));
		const n = undoImport(c.id, batch);
		return { step: 'undone' as const, removed: n };
	}
};
