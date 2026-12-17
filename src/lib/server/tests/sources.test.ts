import { describe, expect, it, beforeEach } from 'vitest';
import { openDb, setDb, type DB } from '../db';
import { createCollection, createItem, listCollections } from '../collections';
import { setSetting, maskedSecrets } from '../settings';
import { downloadCover, formatsOf, search } from '../sources';
import * as metron from '../sources/metron';
import * as tmdb from '../sources/tmdb';
import * as hardcover from '../sources/hardcover';
import { countNewReleases, listReleases, refreshReleases } from '../releases';
import { regalStats, priceOn } from '$lib/regal';
import { TEMPLATES } from '$lib/templates';

let db: DB;
beforeEach(() => {
	db = openDb(':memory:');
	setDb(db);
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** A fake Metron: issue lists by series name, plus each series' type. */
function fakeMetron(calls: string[] = []) {
	const issues = [
		{ id: 1, number: '50', cover_date: '2027-01-01', store_date: '2027-01-06', image: 'https://static.metron.cloud/1.jpg', series: { id: 10, name: 'Star Wars', volume: 3, year_began: 2020 } },
		{ id: 2, number: '3', cover_date: '2027-02-01', store_date: '2027-01-13', image: null, series: { id: 11, name: 'Star Wars Vol. 3', volume: 1, year_began: 2026 } },
		{ id: 3, number: '1', cover_date: '2027-01-01', store_date: '2027-01-20', image: null, series: { id: 12, name: 'Hellboy Omnibus', volume: 1, year_began: 2018 } },
		{ id: 4, number: '7', cover_date: '2027-01-01', store_date: '2027-01-20', image: null, series: { id: 13, name: 'Hellboy and the B.P.R.D.', volume: 1, year_began: 2022 } }
	];
	const types: Record<number, string> = { 10: 'Ongoing Series', 11: 'Trade Paperback', 12: 'Omnibus', 13: 'Limited Series' };
	return (async (input: string | URL | Request) => {
		const u = new URL(String(input));
		calls.push(u.pathname + u.search);
		const series = u.pathname.match(/\/series\/(\d+)\//);
		if (series) return json({ series_type: { name: types[Number(series[1])] } });
		const name = (u.searchParams.get('series_name') ?? '').toLowerCase();
		return json({ results: issues.filter((i) => i.series.name.toLowerCase().includes(name)), next: null });
	}) as typeof fetch;
}

describe('settings', () => {
	it('masks keys', () => {
		setSetting('tmdb_token', 'abcdefgh1234');
		expect(maskedSecrets().tmdb_token).toBe('••••1234');
		expect(maskedSecrets().metron_token).toBeNull();
		setSetting('tmdb_token', '');
		expect(maskedSecrets().tmdb_token).toBeNull();
	});
});

describe('metron', () => {
	it('keeps single issues or trades as each collection asks', async () => {
		const singles = await metron.upcoming('Star Wars', '2027-01-01', 'tok', 'single', fakeMetron());
		expect(singles.map((r) => r.sourceId)).toEqual(['1']);
		expect(singles[0].format).toBe('Single issue');
		expect(singles[0].values.issue).toBe(50);
		const trades = await metron.upcoming('Hellboy', '2027-01-01', 'tok', 'trade', fakeMetron());
		expect(trades.map((r) => r.sourceId)).toEqual(['3']);
		expect(trades[0].format).toBe('Trade paperback');
	});

	it('caches series types', async () => {
		const calls: string[] = [];
		await metron.upcoming('Star Wars', '2027-01-01', 'tok', 'any', fakeMetron(calls));
		await metron.upcoming('Star Wars', '2027-01-01', 'tok', 'any', fakeMetron(calls));
		expect(calls.filter((c) => c.includes('/series/')).length).toBe(2);
	});

	it('uses basic auth for username:password', () => {
		expect(metron.authHeader('alex:pw')).toBe(`Basic ${Buffer.from('alex:pw').toString('base64')}`);
		expect(metron.authHeader('tok')).toBe('Bearer tok');
	});

	it('reads the format setting', () => {
		for (const t of TEMPLATES) createCollection({ name: t.name, style: t.style, color: t.color, settings: t.settings, fields: t.fields }, db);
		const by = Object.fromEntries(listCollections(db).map((c) => [c.name, formatsOf(c)]));
		expect(by['Star Wars comics']).toBe('single');
		expect(by['Hellboy']).toBe('trade');
	});
});

describe('tmdb', () => {
	it('searches with a year and maps posters', async () => {
		let seen = '';
		const f = (async (input: string | URL | Request, init?: RequestInit) => {
			seen = String(input);
			expect((init?.headers as Record<string, string>).authorization).toBe('Bearer eyJabc');
			return json({ results: [{ id: 348, title: 'Alien', release_date: '1979-05-25', poster_path: '/a.jpg' }] });
		}) as typeof fetch;
		const r = await tmdb.search('Alien 1979', 'eyJabc', f);
		expect(seen).toContain('query=Alien');
		expect(seen).toContain('year=1979');
		expect(r[0]).toMatchObject({ title: 'Alien', coverUrl: 'https://image.tmdb.org/t/p/w500/a.jpg' });
		expect(r[0].values.movie).toBe('Alien');
	});

	it('reports a bad key plainly', async () => {
		await expect(tmdb.search('x', 'k', (async () => json({}, 401)) as typeof fetch)).rejects.toThrow(/rejected/);
	});

	it('asks for a key before searching', async () => {
		const c = createCollection({ name: 'Movies', style: 'owned', settings: { source: 'tmdb' }, fields: [{ label: 'Title', type: 'text' }] }, db);
		await expect(search('tmdb', 'Alien', c)).rejects.toThrow(/Settings/);
	});
});

describe('hardcover', () => {
	it('reads search hits', async () => {
		const f = (async () =>
			json({ data: { search: { results: { hits: [{ document: { id: 9, title: 'Thrawn', author_names: ['Timothy Zahn'], release_year: 2017 } }] } } } })) as typeof fetch;
		const r = await hardcover.search('Thrawn', 'tok', f);
		expect(r[0]).toMatchObject({ title: 'Thrawn', sourceId: '9' });
		expect(r[0].values.author).toBe('Timothy Zahn');
	});
});

describe('covers', () => {
	it('only downloads from known image hosts', async () => {
		const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
		const f = (async () => new Response(png)) as typeof fetch;
		expect(await downloadCover('https://image.tmdb.org/t/p/w500/a.jpg', f)).toEqual(png);
		expect(await downloadCover('https://evil.example/a.jpg', f)).toBeNull();
		expect(await downloadCover('http://image.tmdb.org/a.jpg', f)).toBeNull();
		expect(await downloadCover('http://localhost:3000/a.jpg', f)).toBeNull();
	});
});

describe('releases', () => {
	it('saves upcoming releases once and skips ones already owned', async () => {
		const t = TEMPLATES.find((x) => x.name === 'Star Wars comics')!;
		const c = createCollection({ name: t.name, style: t.style, color: t.color, settings: t.settings, fields: t.fields }, db);
		setSetting('metron_token', 'tok');
		const report = await refreshReleases(fakeMetron(), db);
		expect(report[0]).toMatch(/Star Wars comics: 1 upcoming, 1 new/);
		await refreshReleases(fakeMetron(), db);
		expect(listReleases({}, db).map((r) => r.title)).toEqual(['Star Wars (2020) #50']);
		expect(countNewReleases(db)).toBe(1);
		// A collection with no key gets a note instead of an error.
		const n = TEMPLATES.find((x) => x.name === 'Star Wars novels')!;
		createCollection({ name: n.name, style: n.style, color: n.color, settings: n.settings, fields: n.fields }, db);
		expect((await refreshReleases(fakeMetron(), db)).join(' ')).toMatch(/no Hardcover key/);
		// Owning it already means it isn't offered again.
		db.prepare('DELETE FROM releases').run();
		const id = createItem(c.id, { status: 'have', quantity: 1, data: { series: 'Star Wars' }, notes: '', source: 'metron', sourceId: '1' }, db);
		expect(id).toBeGreaterThan(0);
		await refreshReleases(fakeMetron(), db);
		expect(listReleases({}, db)).toEqual([]);
	});
});

describe('regal savings', () => {
	const prices = [
		{ from: '2025-01-01', monthlyFee: 25, ticketPrice: 17 },
		{ from: '2026-07-01', monthlyFee: 27, ticketPrice: 18 }
	];

	it('uses the price in effect on each date', () => {
		expect(priceOn(prices, '2024-12-31')).toBeNull();
		expect(priceOn(prices, '2026-06-30')!.monthlyFee).toBe(25);
		expect(priceOn(prices, '2026-07-01')!.monthlyFee).toBe(27);
	});

	it('counts visits and savings per month and year', () => {
		const visits = ['2025-01-03', '2025-01-10', '2025-01-20', '2026-07-04', '2026-07-05'];
		const years = regalStats(visits, prices, '2026-08-15');
		const y25 = years.find((y) => y.year === '2025')!;
		expect(y25.visits).toBe(3);
		expect(y25.fee).toBe(25 * 12);
		expect(y25.value).toBe(51);
		expect(y25.saved).toBe(51 - 300);
		expect(y25.months[0]).toMatchObject({ month: '2025-01', visits: 3, value: 51, fee: 25, saved: 26 });
		const y26 = years.find((y) => y.year === '2026')!;
		expect(y26.months.length).toBe(8); // through August only
		expect(y26.fee).toBe(25 * 6 + 27 * 2);
		expect(y26.months[6]).toMatchObject({ visits: 2, value: 36, fee: 27, saved: 9 });
	});
});
