import ExcelJS from 'exceljs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, getDb, type DB } from './db';
import { coerceValue, createItem, defaultStatus, listFields, updateItem, getCollection } from './collections';
import type { Field, Item, Status } from '$lib/types';

export interface Sheet {
	name: string;
	headers: string[];
	rows: unknown[][];
}

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 20000;

/** Plain value from an exceljs cell (formulas give their result, rich text its words). */
function cellValue(v: ExcelJS.CellValue): unknown {
	if (v === null || v === undefined) return null;
	if (v instanceof Date) return v;
	if (typeof v === 'object') {
		// A formula gives its last computed result; one that was never computed counts as blank.
		if ('formula' in v || 'sharedFormula' in v || 'result' in v) return cellValue(((v as ExcelJS.CellFormulaValue).result ?? null) as ExcelJS.CellValue);
		if ('richText' in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join('');
		if ('text' in v) return (v as ExcelJS.CellHyperlinkValue).text;
		if ('error' in v) return null;
		return null; // any other kind of cell we don't understand
	}
	return v;
}

const isBlank = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

function tidy(name: string, grid: unknown[][]): Sheet | null {
	const rows = grid.filter((r) => r.some((v) => !isBlank(v)));
	if (!rows.length) return null;
	const width = Math.max(...rows.map((r) => r.length));
	const headers = Array.from({ length: width }, (_, i) => {
		const h = rows[0][i];
		return isBlank(h) ? `Column ${i + 1}` : String(h).trim();
	});
	const body = rows.slice(1, MAX_IMPORT_ROWS + 1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? null));
	return { name, headers, rows: body };
}

export async function readWorkbook(buf: Buffer, filename: string): Promise<Sheet[]> {
	if (buf.length > MAX_IMPORT_BYTES) throw new Error('That file is over 10 MB.');
	if (/\.csv$/i.test(filename)) {
		const sheet = tidy('CSV', parseCsv(buf.toString('utf8')));
		return sheet ? [sheet] : [];
	}
	if (!/\.xlsx$/i.test(filename) || buf.subarray(0, 2).toString() !== 'PK') {
		throw new Error('Upload an .xlsx or .csv file.');
	}
	const wb = new ExcelJS.Workbook();
	await wb.xlsx.load(buf as unknown as ArrayBuffer);
	const out: Sheet[] = [];
	wb.eachSheet((ws) => {
		const grid: unknown[][] = [];
		ws.eachRow({ includeEmpty: false }, (row) => {
			const vals = (row.values as ExcelJS.CellValue[]).slice(1).map(cellValue);
			grid[row.number - 1] = vals;
		});
		const sheet = tidy(ws.name, Array.from(grid, (r) => r ?? []));
		if (sheet) out.push(sheet);
	});
	return out;
}

export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
			else if (c === '"') quoted = false;
			else cell += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') row.push(cell), (cell = '');
		else if (c === '\n' || c === '\r') {
			if (c === '\r' && text[i + 1] === '\n') i++;
			row.push(cell), rows.push(row), (row = []), (cell = '');
		} else cell += c;
	}
	if (cell || row.length) row.push(cell), rows.push(row);
	return rows;
}

/* ---------- mapping ---------- */

/** Where a column goes: a field key, or one of the item's built-in parts. */
export type Target = { kind: 'field'; key: string } | { kind: 'status' } | { kind: 'quantity' } | { kind: 'notes' } | { kind: 'ignore' };

export interface ImportPlan {
	sheets: string[]; // sheet names to read; several are combined (e.g. one tab per year)
	columns: Record<string, Target>; // header text -> target
	mode: 'add' | 'update'; // update = match existing items on matchKey, add the rest
	matchKey?: string;
	/** When no column feeds status: the status every imported row gets. */
	defaultStatus?: Status | null;
	/** The value a status column holds for "have" when it isn't have/want/missing (e.g. "x"): any non-blank = have, blank = missing. */
}

export interface PreviewRow {
	sheet: string;
	rowNumber: number;
	data: Record<string, unknown>;
	status: Status | null;
	quantity: number;
	notes: string;
	problems: string[];
	matchId?: number;
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** Guesses a target for each header from the collection's field labels. */
export function guessColumns(headers: string[], fields: Field[]): Record<string, Target> {
	const out: Record<string, Target> = {};
	const aliases: Record<string, string[]> = {
		rating: ['review out of 10', 'review', 'score'],
		comments: ['comment', 'notes'],
		city: ['place', 'location'],
		cafe_status: ['status'],
		opened: ['opening date'],
		closed: ['closing date'],
		state_or_province: ['state / province (na only)', 'state', 'province']
	};
	for (const h of headers) {
		const n = norm(h);
		const field =
			fields.find((f) => norm(f.label) === n || f.key === n) ??
			fields.find((f) => (aliases[f.key] ?? []).includes(n));
		if (field) out[h] = { kind: 'field', key: field.key };
		else if (['have', 'have?', 'owned', 'got'].includes(n)) out[h] = { kind: 'status' };
		else if (['quantity', 'qty', 'count'].includes(n)) out[h] = { kind: 'quantity' };
		else if (n === 'notes') out[h] = { kind: 'notes' };
		else out[h] = { kind: 'ignore' };
	}
	return out;
}

function statusFrom(v: unknown): Status {
	const s = norm(v);
	if (s === 'want') return 'want';
	if (s === '' || s === 'missing' || s === 'no' || s === 'n') return 'missing';
	return 'have';
}

export function buildPreview(collectionId: number, sheets: Sheet[], plan: ImportPlan, db: DB = getDb()): PreviewRow[] {
	const collection = getCollection(collectionId, db)!;
	const fields = listFields(collectionId, db);
	const byKey = new Map(fields.map((f) => [f.key, f]));
	const hasStatusCol = Object.values(plan.columns).some((t) => t.kind === 'status');
	const base = plan.defaultStatus !== undefined ? plan.defaultStatus : defaultStatus(collection.style);

	let existing: Map<string, Item> | null = null;
	if (plan.mode === 'update' && plan.matchKey) {
		existing = new Map();
		const rows = db.prepare('SELECT * FROM items WHERE collection_id = ?').all(collectionId) as (Omit<Item, 'data'> & { data: string })[];
		for (const r of rows) {
			const item = { ...r, data: JSON.parse(r.data) } as Item;
			const k = norm(item.data[plan.matchKey]);
			if (k) existing.set(k, item);
		}
	}

	const out: PreviewRow[] = [];
	for (const sheet of sheets.filter((s) => plan.sheets.includes(s.name))) {
		sheet.rows.forEach((cells, i) => {
			const row: PreviewRow = { sheet: sheet.name, rowNumber: i + 2, data: {}, status: base, quantity: 1, notes: '', problems: [] };
			sheet.headers.forEach((h, c) => {
				const target = plan.columns[h];
				const raw = cells[c];
				if (!target || target.kind === 'ignore') return;
				if (target.kind === 'status') row.status = statusFrom(raw);
				else if (target.kind === 'quantity') {
					if (isBlank(raw)) return;
					const n = Number(raw);
					if (Number.isFinite(n) && n >= 0) row.quantity = Math.floor(n);
					else row.problems.push(`${h}: “${raw}” isn't a count`);
				} else if (target.kind === 'notes') {
					if (!isBlank(raw)) row.notes = row.notes ? `${row.notes}\n${raw}` : String(raw);
				} else {
					const field = byKey.get(target.key);
					if (!field) return;
					const { value, error } = coerceValue(field.type, raw);
					if (error) {
						row.problems.push(`${h}: ${error}`);
						// Keep the original text in notes so nothing is lost.
						const text = raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw);
						row.notes = row.notes ? `${row.notes}\n${h}: ${text}` : `${h}: ${text}`;
					} else if (value !== undefined) row.data[field.key] = value;
				}
			});
			if (!hasStatusCol && collection.style === 'log') row.status = null;
			const hasQtyCol = sheet.headers.some((h) => plan.columns[h]?.kind === 'quantity' && !isBlank(cells[sheet.headers.indexOf(h)]));
			if (row.status === 'missing' && !hasQtyCol) row.quantity = 0; // missing means none
			if (Object.keys(row.data).length === 0 && !row.notes) return; // nothing usable in this row
			if (existing && plan.matchKey) {
				const hit = existing.get(norm(row.data[plan.matchKey]));
				if (hit) row.matchId = hit.id;
			}
			out.push(row);
		});
	}
	return out;
}

export function commitImport(collectionId: number, rows: PreviewRow[], db: DB = getDb()) {
	const batch = crypto.randomBytes(6).toString('hex');
	let added = 0;
	let updated = 0;
	db.transaction(() => {
		for (const r of rows) {
			if (r.matchId) {
				const cur = db.prepare('SELECT * FROM items WHERE id = ?').get(r.matchId) as Omit<Item, 'data'> & { data: string };
				updateItem(
					r.matchId,
					{
						status: r.status,
						quantity: r.quantity,
						data: { ...JSON.parse(cur.data), ...r.data },
						notes: [cur.notes, r.notes].filter(Boolean).join('\n')
					},
					db
				);
				updated++;
			} else {
				createItem(collectionId, { status: r.status, quantity: r.quantity, data: r.data, notes: r.notes, importBatch: batch }, db);
				added++;
			}
		}
	})();
	return { batch, added, updated };
}

/* ---------- holding an upload between wizard steps ---------- */


const TMP = path.join(DATA_DIR, 'tmp');

export function stashSheets(sheets: Sheet[]): string {
	fs.mkdirSync(TMP, { recursive: true });
	// Clear uploads older than a day.
	for (const f of fs.readdirSync(TMP)) {
		const p = path.join(TMP, f);
		if (Date.now() - fs.statSync(p).mtimeMs > 24 * 3600 * 1000) fs.rmSync(p, { force: true });
	}
	const token = crypto.randomBytes(12).toString('hex');
	const json = JSON.stringify(sheets, (_k, v) => v);
	fs.writeFileSync(path.join(TMP, `${token}.json`), json);
	return token;
}

export function loadSheets(token: string): Sheet[] | null {
	if (!/^[a-f0-9]{24}$/.test(token)) return null;
	const p = path.join(TMP, `${token}.json`);
	if (!fs.existsSync(p)) return null;
	const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
	return JSON.parse(fs.readFileSync(p, 'utf8'), (_k, v) => (typeof v === 'string' && iso.test(v) ? new Date(v) : v));
}

export function dropSheets(token: string) {
	if (/^[a-f0-9]{24}$/.test(token)) fs.rmSync(path.join(TMP, `${token}.json`), { force: true });
}
