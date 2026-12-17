import { describe, expect, it, beforeEach } from 'vitest';
import { openDb, type DB } from '../db';
import { changeQuantity, getItem, coerceValue, createCollection, createItem, listCollections, listItems, searchItems, slugify, updateCollection, validateCollection } from '../collections';
import { TEMPLATES } from '$lib/templates';

let db: DB;
beforeEach(() => {
	db = openDb(':memory:');
});

describe('values', () => {
	it('converts spreadsheet values to field types', () => {
		expect(coerceValue('date', '15.11.1989').value).toBe('1989-11-15');
		expect(coerceValue('date', new Date(Date.UTC(2026, 0, 10))).value).toBe('2026-01-10');
		expect(coerceValue('time', new Date(Date.UTC(1899, 11, 30, 14, 0))).value).toBe('14:00');
		expect(coerceValue('rating', 7).value).toBe(7);
		expect(coerceValue('rating', 11).error).toBeTruthy();
		expect(coerceValue('rating', new Date()).error).toMatch(/date/);
		expect(coerceValue('money', '$1,250.555').value).toBe(1250.56);
		expect(coerceValue('number', 'abc').error).toBeTruthy();
		expect(coerceValue('boolean', 'x').value).toBe(true);
		expect(coerceValue('url', 'javascript:alert(1)').error).toBeTruthy();
		expect(coerceValue('text', '  ').value).toBeUndefined();
	});
});

describe('collections', () => {
	it('creates every template', () => {
		for (const t of TEMPLATES) createCollection({ name: t.name, style: t.style, color: t.color, settings: t.settings, fields: t.fields }, db);
		const all = listCollections(db);
		expect(all.map((c) => c.slug)).toContain('hard-rock-pins');
		expect(all.find((c) => c.name === 'Theater visits')?.settings).toMatchObject({ regal: { prices: [{ monthlyFee: 25, ticketPrice: 17 }] } });
	});

	it('validates input', () => {
		expect(validateCollection({ name: '', style: 'owned', fields: [{ label: 'A', type: 'text' }] })).toBeTruthy();
		expect(validateCollection({ name: 'X', style: 'owned', fields: [] })).toBeTruthy();
		expect(validateCollection({ name: 'X', style: 'owned', fields: [{ label: 'A', type: 'text' }, { label: 'a', type: 'text' }] })).toMatch(/Two fields/);
		expect(validateCollection({ name: 'X', style: 'owned', color: 'red', fields: [{ label: 'A', type: 'text' }] })).toBeTruthy();
	});

	it('keeps slugs unique and field data across renames', () => {
		const a = createCollection({ name: 'Comics', style: 'checklist', fields: [{ label: 'Title', type: 'text' }] }, db);
		const b = createCollection({ name: 'Comics', style: 'checklist', fields: [{ label: 'Title', type: 'text' }] }, db);
		expect(slugify('Hellboy: Vol 1!')).toBe('hellboy-vol-1');
		expect(b.slug).toBe('comics-2');
		createItem(a.id, { status: 'have', quantity: 1, data: { title: 'Seed of Destruction' }, notes: '' }, db);
		updateCollection(a.id, { name: 'Hellboy', style: 'checklist', fields: [{ label: 'Name', type: 'text', key: 'title' }] }, db);
		expect(listItems(a.id, db)[0].data.title).toBe('Seed of Destruction');
		expect(searchItems('seed', 10, db)).toHaveLength(1);
		expect(searchItems('%', 10, db)).toHaveLength(0);
	});

	it('changes how many you have and keeps status in step', () => {
		const c = createCollection({ name: 'Pins', style: 'checklist', fields: [{ label: 'City', type: 'text' }] }, db);
		const id = createItem(c.id, { status: 'have', quantity: 1, data: { city: 'Barcelona' }, notes: '' }, db);
		changeQuantity(id, 1, db);
		expect(getItem(id, db)).toMatchObject({ quantity: 2, status: 'have' });
		changeQuantity(id, -1, db);
		changeQuantity(id, -1, db);
		expect(getItem(id, db)).toMatchObject({ quantity: 0, status: 'missing' });
		changeQuantity(id, -1, db);
		expect(getItem(id, db)!.quantity).toBe(0);
		changeQuantity(id, 1, db);
		expect(getItem(id, db)).toMatchObject({ quantity: 1, status: 'have' });
	});
});
