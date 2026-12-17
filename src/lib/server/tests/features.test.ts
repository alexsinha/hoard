import { describe, expect, it, beforeEach } from 'vitest';
import { openDb, setDb, type DB } from '../db';
import { createCollection, createItem, getItem, listFields, updateCollection } from '../collections';
import { setSetting } from '../settings';
import { runEnrich, type EnrichStatus } from '../enrich';
import { listPhotos } from '../photos';
import { createUser, forgetAllDevices, isTrustedDevice, listTrustedDevices, trustDevice } from '../auth';
import { compareGroups, groupKeys, groupSpec } from '$lib/grouping';
import { TEMPLATES } from '$lib/templates';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let db: DB;
beforeEach(() => {
	db = openDb(':memory:');
	setDb(db);
});

const make = (name: string) => {
	const t = TEMPLATES.find((x) => x.name === name)!;
	return createCollection({ name: t.name, style: t.style, color: t.color, settings: t.settings, fields: t.fields }, db);
};

describe('groups', () => {
	it('groups theater visits by year then month, newest first', () => {
		const c = make('Theater visits');
		const spec = groupSpec(c, listFields(c.id, db))!;
		expect(spec.mode).toBe('month');
		const a = groupKeys(spec, '2025-03-14');
		expect(a.map((k) => k.label)).toEqual(['2025', 'March']);
		const b = groupKeys(spec, '2026-01-02');
		expect(compareGroups(a, b, true)).toBeGreaterThan(0);
		expect(compareGroups(groupKeys(spec, undefined), b, true)).toBeGreaterThan(0); // no date goes last
	});

	it('groups comics by series and can be turned off', () => {
		const c = make('Star Wars comics');
		const fields = listFields(c.id, db);
		const spec = groupSpec(c, fields)!;
		expect(spec.field.key).toBe('series');
		expect(groupKeys(spec, 'Star Wars (2020)')[0].label).toBe('Star Wars (2020)');
		expect(groupSpec({ ...c, settings: { ...c.settings, groupBy: '' } }, fields)).toBeNull();
	});
});

describe('posters and details', () => {
	it('matches by title and visit year, fills details and saves one poster per entry', async () => {
		process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hoard-'));
		const c = make('Theater visits');
		setSetting('tmdb_token', 'eyJtest', db);
		const a = createItem(c.id, { status: null, quantity: 1, data: { movie: 'Dune: Part Two', date: '2024-03-02' }, notes: '' }, db);
		const b = createItem(c.id, { status: null, quantity: 1, data: { movie: 'Dune: Part Two', date: '2024-03-09' }, notes: '' }, db);
		const z = createItem(c.id, { status: null, quantity: 1, data: { movie: 'Nonexistent Film', date: '2024-03-09' }, notes: '' }, db);
		const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
		const calls: string[] = [];
		const f = (async (input: string | URL | Request) => {
			const u = new URL(String(input));
			calls.push(u.pathname + u.search);
			if (u.hostname === 'image.tmdb.org') return new Response(png);
			if (u.pathname === '/3/search/movie') {
				const q = u.searchParams.get('query');
				return Response.json({ results: q === 'Dune: Part Two' ? [{ id: 693134, title: 'Dune: Part Two', release_date: '2024-02-27', poster_path: '/d2.jpg' }] : [] });
			}
			if (u.pathname === '/3/movie/693134')
				return Response.json({
					id: 693134,
					title: 'Dune: Part Two',
					poster_path: '/d2.jpg',
					genres: [{ name: 'Science Fiction' }, { name: 'Adventure' }],
					production_companies: [{ name: 'Legendary Pictures' }],
					budget: 190000000,
					revenue: 714000000,
					credits: { crew: [{ job: 'Director', name: 'Denis Villeneuve' }, { job: 'Writer', name: 'Jon Spaihts' }] },
					runtime: 167,
					release_dates: { results: [{ iso_3166_1: 'GB', release_dates: [{ certification: '12A', type: 3 }] }, { iso_3166_1: 'US', release_dates: [{ certification: '', type: 1 }, { certification: 'PG-13', type: 3 }] }] }
				});
			return new Response('nope', { status: 404 });
		}) as typeof fetch;
		const status: EnrichStatus = { label: 'test', running: true, total: 0, done: 0, updated: 0, notFound: [], error: null, finishedAt: null };
		await runEnrich(c.id, 'eyJtest', status, f, db);
		expect(status).toMatchObject({ total: 3, done: 3, updated: 2, notFound: ['Nonexistent Film'] });
		const item = getItem(a, db)!;
		expect(item.data).toMatchObject({ genre: ['Science Fiction', 'Adventure'], director: 'Denis Villeneuve', studio: 'Legendary Pictures', budget: 190000000, revenue: 714000000, rated: 'PG-13', runtime: 167 });
		expect(item.source_id).toBe('693134');
		expect(listPhotos(a, db).length).toBe(1);
		expect(listPhotos(b, db).length).toBe(1);
		expect(listPhotos(z, db).length).toBe(0);
		// Details and poster were fetched once for the two visits.
		expect(calls.filter((x) => x.startsWith('/3/movie/')).length).toBe(1);
		expect(calls.filter((x) => x.includes('d2.jpg')).length).toBe(1);
		expect(listFields(c.id, db).map((x) => x.key)).toEqual(expect.arrayContaining(['genre', 'director', 'studio', 'budget', 'revenue']));
	});
});

describe('trusted devices', () => {
	it('trusts for 30 days, only for its own user, and can be forgotten', async () => {
		const u = await createUser('alex', 'a long enough password', db);
		const now = Date.now();
		const t = trustDevice(u.id, 'Chrome on Mac', db, now);
		expect(isTrustedDevice(u.id, t, db, now + 86400_000)).toBe(true);
		expect(isTrustedDevice(u.id + 1, t, db, now)).toBe(false);
		expect(isTrustedDevice(u.id, 'made-up', db, now)).toBe(false);
		expect(isTrustedDevice(u.id, t, db, now + 31 * 86400_000)).toBe(false);
		const t2 = trustDevice(u.id, 'Safari on iPhone', db);
		expect(listTrustedDevices(u.id, db).length).toBe(1);
		forgetAllDevices(u.id, db);
		expect(isTrustedDevice(u.id, t2, db)).toBe(false);
	});
});

describe('show in table', () => {
	it('keeps movie details off the table but on the item, and remembers changes', () => {
		const c = make('Theater visits');
		const fields = listFields(c.id, db);
		expect(fields.filter((f) => !f.inList).map((f) => f.key)).toEqual(['rated', 'runtime', 'genre', 'director', 'studio', 'budget', 'revenue']);
		updateCollection(c.id, { name: c.name, style: c.style, color: c.color, settings: c.settings, fields: fields.map((f) => ({ ...f, inList: f.key === 'theater' ? false : f.inList })) }, db);
		expect(listFields(c.id, db).find((f) => f.key === 'theater')!.inList).toBe(false);
		expect(listFields(c.id, db).find((f) => f.key === 'movie')!.inList).toBe(true);
	});
});
