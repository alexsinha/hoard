import { describe, expect, it, beforeEach, beforeAll } from 'vitest';
import ExcelJS from 'exceljs';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { openDb, type DB } from '../db';
import { createCollection, listItems } from '../collections';
import { buildPreview, commitImport, guessColumns, parseCsv, readWorkbook } from '../import';
import { TEMPLATES } from '$lib/templates';

let db: DB;
beforeAll(() => {
	process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hoard-test-'));
});
beforeEach(() => {
	db = openDb(':memory:');
});

const fromTemplate = (id: string) => {
	const t = TEMPLATES.find((x) => x.id === id)!;
	return createCollection({ name: t.name, style: t.style, color: t.color, fields: t.fields }, db);
};

async function workbook(sheets: Record<string, unknown[][]>): Promise<Buffer> {
	const wb = new ExcelJS.Workbook();
	for (const [name, rows] of Object.entries(sheets)) {
		const ws = wb.addWorksheet(name);
		rows.forEach((r) => ws.addRow(r));
	}
	return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('reading files', () => {
	it('parses CSV with quotes', () => {
		expect(parseCsv('a,b\n"x, y","say ""hi"""\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
	});

	it('rejects files that are not spreadsheets', async () => {
		await expect(readWorkbook(Buffer.from('hello'), 'x.xlsx')).rejects.toThrow(/xlsx/);
		await expect(readWorkbook(Buffer.from('hello'), 'x.exe')).rejects.toThrow();
	});
});

describe('theater log import (one tab per year)', () => {
	it('combines tabs and keeps bad ratings in notes', async () => {
		const c = fromTemplate('theater');
		const buf = await workbook({
			'2026': [
				['Movie', 'Date', 'Time', 'Review out of 10', 'Comments'],
				['Primate', new Date(Date.UTC(2026, 0, 10)), new Date(Date.UTC(1899, 11, 30, 14, 0)), 5],
				['Gundam Premiere Night', new Date(Date.UTC(2026, 0, 12)), new Date(Date.UTC(1899, 11, 30, 19, 0)), new Date(Date.UTC(2026, 0, 10)), 'Double feature']
			],
			'2025': [
				['Movie', 'Date', 'Time', 'Review out of 10', 'Comments'],
				['Flight Risk', new Date(Date.UTC(2025, 0, 30)), new Date(Date.UTC(1899, 11, 30, 19, 35)), 6]
			],
			Sheet1: [[]]
		});
		const sheets = await readWorkbook(buf, 'Regal unlimited.xlsx');
		expect(sheets.map((s) => s.name).sort()).toEqual(['2025', '2026']); // Sheet1 (empty) is dropped
		const columns = guessColumns(sheets.find((s) => s.name === '2026')!.headers, (await import('../collections')).listFields(c.id, db));
		expect(columns['Review out of 10']).toEqual({ kind: 'field', key: 'rating' });
		const rows = buildPreview(c.id, sheets, { sheets: ['2026', '2025'], columns, mode: 'add' }, db);
		expect(rows).toHaveLength(3);
		const primate = rows.find((r) => r.data.movie === 'Primate')!;
		const gundam = rows.find((r) => r.data.movie === 'Gundam Premiere Night')!;
		expect(primate).toMatchObject({ status: null, data: { date: '2026-01-10', time: '14:00', rating: 5 } });
		expect(gundam.problems[0]).toMatch(/date/);
		expect(gundam.notes).toContain('Review out of 10: 2026-01-10');
		const result = commitImport(c.id, rows, db);
		expect(result).toMatchObject({ added: 3, updated: 0 });
	});
});

describe('Hard Rock pins import (master list, then owned list)', () => {
	it('marks cities from the tracker as have with quantities', async () => {
		const c = fromTemplate('hardrock');
		const buf = await workbook({
			Tracker: [
				['Place', 'Quantity'],
				['Amsterdam', 1],
				['Barcelona', 2],
				['Andheri', 1]
			],
			'Master Location List': [
				['City', 'Status', 'Opening Date', 'Closing Date', 'Country', 'State / Province (NA Only)', 'Have?'],
				['Acapulco', 'CLOSED', '15.11.1989', '17.01.2014', 'Mexico', 'Guerrero', { formula: 'IFNA(VLOOKUP(A2,Tracker!A:A,1,false),"")' }],
				['Amsterdam', 'OPEN', '20.03.1999', '-', 'Netherlands', null, null],
				['Barcelona', 'OPEN', '01.01.2000', '-', 'Spain', null, null]
			]
		});
		const sheets = await readWorkbook(buf, 'Hardrock Pins.xlsx');
		const { listFields } = await import('../collections');
		const fields = listFields(c.id, db);

		const master = sheets.find((s) => s.name === 'Master Location List')!;
		const mcols = guessColumns(master.headers, fields);
		expect(mcols['Status']).toEqual({ kind: 'field', key: 'cafe_status' });
		expect(mcols['Have?']).toEqual({ kind: 'status' });
		const step1 = buildPreview(c.id, sheets, { sheets: [master.name], columns: mcols, mode: 'add' }, db);
		expect(step1.every((r) => r.status === 'missing')).toBe(true);
		expect(step1[0].data.opened).toBe('1989-11-15');
		expect(step1[1].problems).toEqual([]); // "-" means no closing date
		expect(step1[1].data.closed).toBeUndefined();
		commitImport(c.id, step1, db);

		const tracker = sheets.find((s) => s.name === 'Tracker')!;
		const tcols = guessColumns(tracker.headers, fields);
		expect(tcols).toEqual({ Place: { kind: 'field', key: 'city' }, Quantity: { kind: 'quantity' } });
		const step2 = buildPreview(c.id, sheets, { sheets: ['Tracker'], columns: tcols, mode: 'update', matchKey: 'city' }, db);
		expect(step2.filter((r) => r.matchId)).toHaveLength(2);
		const res = commitImport(c.id, step2, db);
		expect(res).toMatchObject({ added: 1, updated: 2 });

		const items = listItems(c.id, db);
		const by = (city: string) => items.find((i) => i.data.city === city)!;
		expect(by('Barcelona')).toMatchObject({ status: 'have', quantity: 2 });
		expect(by('Barcelona').data.country).toBe('Spain');
		expect(by('Acapulco')).toMatchObject({ status: 'missing', quantity: 0 });
		expect(by('Andheri').status).toBe('have');
	});
});

describe('snowflakes import', () => {
	it('reads an x as have and a blank as missing', async () => {
		const c = fromTemplate('snowflakes');
		const buf = await workbook({ Sheet1: [['year', 'Have'], [2003, null], [2004, 'x']] });
		const sheets = await readWorkbook(buf, 'Swarovski snowflakes.xlsx');
		const { listFields } = await import('../collections');
		const cols = guessColumns(sheets[0].headers, listFields(c.id, db));
		const rows = buildPreview(c.id, sheets, { sheets: ['Sheet1'], columns: cols, mode: 'add' }, db);
		expect(rows.map((r) => [r.data.year, r.status])).toEqual([
			[2003, 'missing'],
			[2004, 'have']
		]);
	});
});
