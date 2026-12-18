import { describe, expect, it, beforeEach } from 'vitest';
import { openDb, setDb, type DB } from '../db';
import { createCollection, createItem, getItem, listFields, listItems } from '../collections';
import { addSeries, runComicDetails } from '../comics';
import { newStatus } from '../jobs';
import * as metron from '../sources/metron';
import { itemTitle } from '$lib/types';
import { TEMPLATES } from '$lib/templates';

let db: DB;
beforeEach(() => {
	db = openDb(':memory:');
	setDb(db);
});

const make = (name: string) => {
	const t = TEMPLATES.find((x) => x.name === name)!;
	return createCollection({ name: t.name, style: t.style, color: t.color, settings: t.settings, fields: t.fields }, db);
};

const ISSUES = [
	{ id: 101, number: '1', issue_name: 'Star Wars (2020) #1', cover_date: '2020-03-01', store_date: '2020-01-01', series: { id: 7, name: 'Star Wars', volume: 3, year_began: 2020 } },
	{ id: 102, number: '2', issue_name: 'Star Wars (2020) #2', cover_date: '2020-04-01', store_date: '2020-02-05', series: { id: 7, name: 'Star Wars', volume: 3, year_began: 2020 } },
	{ id: 103, number: '3', issue_name: 'Star Wars (2020) #3', cover_date: '2020-05-01', store_date: '2020-03-04', series: { id: 7, name: 'Star Wars', volume: 3, year_began: 2020 } }
];

/** A fake Metron that only honours the `series` filter, to check the code notices an ignored `series_id`. */
function fakeMetron(calls: string[] = []) {
	return (async (input: string | URL | Request) => {
		const u = new URL(String(input));
		calls.push(u.pathname + u.search);
		const p = u.pathname;
		if (p === '/api/series/7/')
			return Response.json({ id: 7, name: 'Star Wars', display_name: 'Star Wars (2020)', publisher: { name: 'Marvel' }, series_type: { name: 'Ongoing Series' }, year_began: 2020, issue_count: 3, cv_id: 123, resource_url: 'https://metron.cloud/series/star-wars-2020/' });
		if (p === '/api/issue/') {
			if (u.searchParams.get('series') === '7') return Response.json({ results: ISSUES, next: null });
			if (u.searchParams.get('series_name')) return Response.json({ results: ISSUES.filter((i) => i.number === u.searchParams.get('number')) });
			return Response.json({ results: [{ ...ISSUES[0], id: 999, series: { id: 50, name: 'Other', volume: 1, year_began: 1999 } }], next: 'more' });
		}
		const m = p.match(/^\/api\/issue\/(\d+)\/$/);
		if (m) {
			const id = Number(m[1]);
			return Response.json({
				id,
				number: String(id - 100),
				publisher: { name: 'Marvel' },
				series: { id: 7, name: 'Star Wars', year_began: 2020 },
				name: [`Story ${id}`],
				cover_date: '2020-03-01',
				store_date: '2020-01-01',
				price: '4.99',
				upc: '75960609999',
				page: 32,
				desc: 'Luke and friends.',
				credits: [{ creator: 'Charles Soule', role: [{ name: 'Writer' }] }, { creator: 'Jesus Saiz', role: [{ name: 'Artist' }] }],
				cv_id: 700000 + id,
				resource_url: `https://metron.cloud/issue/star-wars-2020-${id - 100}/`,
				image: null
			});
		}
		return new Response('no', { status: 404 });
	}) as typeof fetch;
}

describe('comic series', () => {
	it('lists a series even when Metron ignores the first filter name', async () => {
		const issues = await metron.seriesIssues(7, 'u:p', fakeMetron());
		expect(issues.map((i) => i.number)).toEqual(['1', '2', '3']);
	});

	it('adds every issue, marks the ticked ones have, and skips ones already there', async () => {
		const c = make('Star Wars comics');
		const f = fakeMetron();
		const series = await metron.seriesInfo(7, 'u:p', f);
		const issues = await metron.seriesIssues(7, 'u:p', f);
		expect(addSeries(c.id, series, issues, new Set(['102']), db)).toBe(3);
		expect(addSeries(c.id, series, issues, new Set(), db)).toBe(0);
		const items = listItems(c.id, db);
		expect(items.map((i) => i.status)).toEqual(['missing', 'have', 'missing']);
		const fields = listFields(c.id, db);
		expect(itemTitle(fields, items[1])).toBe('Star Wars (2020) #2');
		expect(items[1].data).toMatchObject({ series: 'Star Wars (2020)', issue: 2, publisher: 'Marvel', metron_id: '102' });
		expect(fields.find((x) => x.key === 'issue')!.type).toBe('text');
		expect(fields.find((x) => x.key === 'summary')!.inList).toBe(false);
	});

	it('fills in details, and matches hand-entered issues by series and number', async () => {
		const c = make('Star Wars comics');
		const f = fakeMetron();
		addSeries(c.id, await metron.seriesInfo(7, 'u:p', f), (await metron.seriesIssues(7, 'u:p', f)).slice(0, 1), new Set(['101']), db);
		const mine = createItem(c.id, { status: 'have', quantity: 1, data: { series: 'Star Wars (2020)', issue: 3 }, notes: '' }, db);
		const lost = createItem(c.id, { status: 'have', quantity: 1, data: { series: 'Nope', issue: 1 }, notes: '' }, db);
		const s = newStatus('test');
		await runComicDetails(c.id, 'u:p', s, f, db, 0);
		expect(s).toMatchObject({ total: 3, done: 3, updated: 2, notFound: ['Nope #1'] });
		const a = listItems(c.id, db)[0];
		expect(a.data).toMatchObject({
			writer: 'Charles Soule',
			story_title: 'Story 101',
			cover_price: 4.99,
			page_count: 32,
			upc: '75960609999',
			summary: 'Luke and friends.',
			comic_vine_id: '700101',
			comic_vine_page: 'https://comicvine.gamespot.com/issue/4000-700101/',
			metron_page: 'https://metron.cloud/issue/star-wars-2020-1/'
		});
		const b = getItem(mine, db)!;
		expect(b.source_id).toBe('103');
		expect(b.data.writer).toBe('Charles Soule');
		expect(getItem(lost, db)!.source_id).toBeNull();
	});
});

describe('series limits', () => {
	const SERIES = [
		{ id: 1, series: 'Star Wars (1977)', year_began: 1977, issue_count: 107, publisher: 'Marvel' },
		{ id: 2, series: 'Star Wars (2015)', year_began: 2015, issue_count: 75, publisher: 'Marvel' },
		{ id: 3, series: 'Star Wars: Darth Vader (2020)', year_began: 2020, issue_count: 50, publisher: 'Marvel' },
		{ id: 4, series: 'Star Wars Adventures (2017)', year_began: 2017, issue_count: 30, publisher: 'IDW Publishing' },
		{ id: 5, series: 'Hellboy (1994)', year_began: 1994, issue_count: 5, publisher: 'Dark Horse Comics' }
	];
	const fake = (calls: string[]) =>
		(async (input: string | URL | Request) => {
			const u = new URL(String(input));
			calls.push(u.pathname + u.search);
			if (u.pathname === '/api/series/') {
				const pub = u.searchParams.get('publisher_name')?.toLowerCase();
				return Response.json({ results: SERIES.filter((s) => !pub || s.publisher.toLowerCase().includes(pub)) });
			}
			const m = u.pathname.match(/^\/api\/series\/(\d+)\/$/);
			if (m) {
				const s = SERIES.find((x) => x.id === Number(m[1]))!;
				return Response.json({ id: s.id, name: s.series.replace(/ \(\d+\)$/, ''), publisher: { name: s.publisher }, series_type: { name: 'Ongoing Series' }, year_began: s.year_began });
			}
			if (u.pathname === '/api/issue/')
				return Response.json({
					results: SERIES.map((s, i) => ({ id: 500 + i, number: '1', issue_name: `${s.series} #1`, cover_date: '2026-12-01', store_date: '2026-12-20', series: { id: s.id, name: s.series.replace(/ \(\d+\)$/, ''), volume: 1, year_began: s.year_began } })),
					next: null
				});
			return new Response('no', { status: 404 });
		}) as typeof fetch;

	it('only offers series with the text, from the allowed publishers, started late enough', async () => {
		const calls: string[] = [];
		const limit = { contains: 'star wars', publishers: ['Marvel', 'Dark Horse'], sinceYear: 2015 };
		const hits = await metron.searchSeries('Star', '', 'k', fake(calls), limit);
		expect(hits.map((h) => h.id).sort()).toEqual([2, 3]);
		expect(calls.filter((c) => c.startsWith('/api/series/?')).length).toBe(2); // one search per publisher
	});

	it('filters lookups and new releases the same way', async () => {
		const limit = { contains: 'Star Wars', publishers: ['Marvel'], sinceYear: 2015 };
		const found = await metron.search('Star Wars 1', 'k', 'any', fake([]), limit);
		expect(found.map((r) => r.values.series).sort()).toEqual(['Star Wars (2015)', 'Star Wars: Darth Vader (2020)']);
		const up = await metron.upcoming('Star Wars', '2026-12-01', 'k', 'any', fake([]), limit);
		expect(up.length).toBe(2);
		const none = await metron.upcoming('Star Wars', '2026-12-01', 'k', 'any', fake([]));
		expect(none.length).toBe(5);
	});

	it('reads the limits from collection settings', async () => {
		const { limitOf } = await import('../sources');
		const c = make('Star Wars comics');
		expect(limitOf({ ...c, settings: { ...c.settings, seriesContains: 'Star Wars', publishers: ['Marvel'], sinceYear: 2015 } })).toEqual({ contains: 'Star Wars', publishers: ['Marvel'], sinceYear: 2015 });
		expect(limitOf({ ...c, settings: {} })).toEqual(metron.NO_LIMIT);
	});
});

describe('lookup paging', () => {
	it('keeps looking past a first page of filtered-out old issues', async () => {
		const calls: string[] = [];
		const old = Array.from({ length: 40 }, (_, k) => ({ id: k + 1, number: String(k + 1), cover_date: '1978-01-01', series: { id: 1, name: 'Star Wars', volume: 1, year_began: 1977 } }));
		const modern = [{ id: 900, number: '1', cover_date: '2015-03-01', series: { id: 2, name: 'Star Wars', volume: 2, year_began: 2015 } }];
		const f = (async (input: string | URL | Request) => {
			const u = new URL(String(input));
			calls.push(u.pathname + u.search);
			if (u.pathname === '/api/issue/') return Response.json(u.searchParams.get('page') === '1' ? { results: old, next: 'p2' } : { results: modern, next: null });
			return Response.json({ id: 2, name: 'Star Wars', publisher: { name: 'Marvel' }, series_type: { name: 'Ongoing Series' }, year_began: 2015 });
		}) as typeof fetch;
		const found = await metron.search('Star Wars', 'k', 'single', f, { contains: '', publishers: ['Marvel'], sinceYear: 2015 });
		expect(found.map((r) => r.sourceId)).toEqual(['900']);
		expect(calls[0]).toContain('publisher_name=Marvel');
		expect(calls[0]).toContain('cover_date_range_after=2015-01-01');
	});
});

describe('series search names', () => {
	it('sends a year in brackets as its own filter', async () => {
		const calls: string[] = [];
		const f = (async (input: string | URL | Request) => {
			calls.push(String(input));
			return Response.json({ results: [{ id: 2, series: 'Star Wars (2015)', year_began: 2015 }], next: null });
		}) as typeof fetch;
		const hits = await metron.searchSeries('star wars (2015)', 'Marvel', 'k', f);
		expect(hits.map((h) => h.id)).toEqual([2]);
		const u = new URL(calls[0]);
		expect(u.searchParams.get('name')).toBe('star wars');
		expect(u.searchParams.get('year_began')).toBe('2015');
		await metron.searchSeries('Star Wars: Darth Vader', '', 'k', f);
		expect(new URL(calls[1]).searchParams.get('name')).toBe('Star Wars Darth Vader');
	});
});

describe('item page layout', () => {
	it('gives comic story titles and summaries their own row, and keeps the choice when fields are saved', async () => {
		const { updateCollection, getCollection } = await import('../collections');
		const c = make('Star Wars comics');
		const { ensureComicFields } = await import('../comics');
		ensureComicFields(c.id, db);
		const byKey = () => Object.fromEntries(listFields(c.id, db).map((f) => [f.key, f.detail]));
		expect(byKey()).toMatchObject({ story_title: 'row', summary: 'row', writer: 'grid' });
		const fields = listFields(c.id, db).map((f) => ({ ...f, detail: f.key === 'writer' ? ('hidden' as const) : f.detail }));
		const cur = getCollection(c.id, db)!;
		updateCollection(c.id, { name: cur.name, style: cur.style, color: cur.color, icon: cur.icon, fields }, db);
		expect(byKey()).toMatchObject({ story_title: 'row', writer: 'hidden' });
	});
});

describe('lookup by ID', () => {
	it('reads Metron and Comic Vine IDs', () => {
		expect(metron.parseId('8335')).toEqual({ kind: 'metron', id: 8335 });
		expect(metron.parseId('Metron: 8335')).toEqual({ kind: 'metron', id: 8335 });
		expect(metron.parseId('cv 731978')).toEqual({ kind: 'cv', id: 731978 });
		expect(metron.parseId('Comic Vine #731978')).toEqual({ kind: 'cv', id: 731978 });
		expect(metron.parseId('https://comicvine.gamespot.com/star-wars-1/4000-731978/')).toEqual({ kind: 'cv', id: 731978 });
		expect(metron.parseId('Star Wars 1')).toBeNull();
	});

	it('finds an issue by ID even when the collection limits would hide it', async () => {
		const calls: string[] = [];
		const f = (async (input: string | URL | Request) => {
			const u = new URL(String(input));
			calls.push(u.pathname + u.search);
			if (u.pathname === '/api/issue/8335/') return Response.json({ id: 8335, number: '1', cover_date: '1977-07-01', series: { id: 1, name: 'Star Wars', year_began: 1977 } });
			if (u.pathname === '/api/issue/') return Response.json({ results: [{ id: 8335, number: '1', cover_date: '1977-07-01', series: { id: 1, name: 'Star Wars', volume: 1, year_began: 1977 } }] });
			if (u.pathname === '/api/series/') return Response.json({ results: [{ id: 1, series: 'Star Wars (1977)', year_began: 1977, issue_count: 107 }] });
			return Response.json({ id: 1, name: 'Star Wars', publisher: { name: 'Marvel' }, series_type: { name: 'Trade Paperback' }, year_began: 1977, issue_count: 107 });
		}) as typeof fetch;
		const limit = { contains: 'Hellboy', publishers: ['Dark Horse'], sinceYear: 2015 };
		expect((await metron.search('metron 8335', 'k', 'single', f, limit)).map((r) => r.sourceId)).toEqual(['8335']);
		expect((await metron.search('cv 731978', 'k', 'single', f, limit)).map((r) => r.sourceId)).toEqual(['8335']);
		expect(calls).toContain('/api/issue/?cv_id=731978');
		expect((await metron.searchSeries('metron 1', '', 'k', f, limit)).map((s) => s.id)).toEqual([1]);
		expect((await metron.searchSeries('cv 2000', 'Marvel', 'k', f, limit)).map((s) => s.name)).toEqual(['Star Wars (1977)']);
	});
});

describe('adding several series', () => {
	it('adds every issue of each ticked series, then fills in details', async () => {
		const { startAddSeries } = await import('../comics');
		const { jobStatus } = await import('../jobs');
		const c = make('Star Wars comics');
		db.prepare("INSERT INTO settings (key, value) VALUES ('metron_token', 'u:p') ON CONFLICT(key) DO UPDATE SET value = excluded.value").run();
		startAddSeries(c.id, [7], true, fakeMetron(), db, 0);
		for (let n = 0; n < 50 && jobStatus(c.id)?.running; n++) await new Promise((r) => setTimeout(r, 10));
		const items = listItems(c.id, db);
		expect(items.length).toBe(3);
		expect(items.every((i) => i.status === 'have')).toBe(true);
		expect(items.find((i) => i.data.issue === 1)?.data.story_title).toBe('Story 101');
		expect(jobStatus(c.id)?.error).toBeNull();
	});

	it('splits writers and tags into separate pick-list values', async () => {
		const { facetValues } = await import('$lib/grouping');
		expect(facetValues('Charles Soule, Jason Aaron')).toEqual(['Charles Soule', 'Jason Aaron']);
		expect(facetValues('Kieron Gillen & Salvador Larroca')).toEqual(['Kieron Gillen', 'Salvador Larroca']);
		expect(facetValues(['Action', 'Sci-Fi'])).toEqual(['Action', 'Sci-Fi']);
		expect(facetValues(undefined)).toEqual([]);
	});
});

describe('search by writer', () => {
	const fake = (calls: string[]) =>
		(async (input: string | URL | Request) => {
			const u = new URL(String(input));
			calls.push(u.pathname + u.search);
			if (u.pathname === '/api/creator/') return Response.json({ results: [{ id: 11, name: 'Charles Soule' }, { id: 12, name: 'Charles Soule Jr.' }] });
			if (u.pathname === '/api/series/') return Response.json({ results: [{ id: 2, series: 'Star Wars (2020)', year_began: 2020 }], next: null });
			if (u.pathname === '/api/issue/') return Response.json({ results: [{ id: 101, number: '1', cover_date: '2020-03-01', series: { id: 7, name: 'Star Wars', volume: 3, year_began: 2020 } }], next: null });
			return Response.json({ id: 7, name: 'Star Wars', publisher: { name: 'Marvel' }, series_type: { name: 'Ongoing Series' }, year_began: 2020 });
		}) as typeof fetch;

	it('finds series a writer worked on, with or without a name', async () => {
		const calls: string[] = [];
		expect((await metron.searchSeries('', '', 'k', fake(calls), metron.NO_LIMIT, 'charles soule')).map((s) => s.id)).toEqual([2]);
		expect(calls).toContain('/api/series/?creator_id=11&page=1');
		await metron.searchSeries('Star Wars', '', 'k', fake(calls), metron.NO_LIMIT, 'Charles Soule');
		expect(calls.at(-1)).toBe('/api/series/?name=Star+Wars&creator_id=11&page=1');
	});

	it('reads "by" in an issue lookup', async () => {
		expect(metron.splitWriter('Star Wars 3 by Charles Soule')).toEqual({ title: 'Star Wars 3', writer: 'Charles Soule' });
		expect(metron.splitWriter('Hellboy 3')).toEqual({ title: 'Hellboy 3', writer: '' });
		const calls: string[] = [];
		const found = await metron.search('Star Wars 1 by Charles Soule', 'k', 'any', fake(calls));
		expect(found.map((r) => r.sourceId)).toEqual(['101']);
		expect(calls).toContain('/api/issue/?creator_id=11&series_name=Star+Wars&number=1&page=1');
	});
});

describe('series ID search', () => {
	it('finds the series from an issue ID, as shown on a comic page', async () => {
		const f = (async (input: string | URL | Request) => {
			const u = new URL(String(input));
			if (u.pathname === '/api/series/8335/') return new Response('no', { status: 404 });
			if (u.pathname === '/api/issue/8335/') return Response.json({ id: 8335, number: '1', series: { id: 7, name: 'Star Wars' } });
			return Response.json({ id: 7, name: 'Star Wars', display_name: 'Star Wars (2020)', publisher: { name: 'Marvel' }, series_type: { name: 'Ongoing Series' }, year_began: 2020, issue_count: 50 });
		}) as typeof fetch;
		const hits = await metron.searchSeries('8335', '', 'k', f);
		expect(hits).toEqual([expect.objectContaining({ id: 7, name: 'Star Wars (2020)', note: 'Has the issue with Metron ID 8335 (#1)' })]);
	});
});

describe('Comic Vine IDs', () => {
	it('reads 4050- and 4000- style IDs', () => {
		expect(metron.parseId('4050-91273')).toEqual({ kind: 'cv', id: 91273 });
		expect(metron.parseId('cv 4000-731978')).toEqual({ kind: 'cv', id: 731978 });
	});

	it('tries a bare number as a Comic Vine ID when Metron has no such series or issue', async () => {
		const calls: string[] = [];
		const f = (async (input: string | URL | Request) => {
			const u = new URL(String(input));
			calls.push(u.pathname + u.search);
			if (u.pathname === '/api/series/91273/' || u.pathname === '/api/issue/91273/') return new Response('no', { status: 404 });
			if (u.pathname === '/api/series/') return Response.json({ results: [{ id: 2, series: 'Star Wars (2015)', year_began: 2015, issue_count: 75 }] });
			if (u.pathname === '/api/issue/') return Response.json({ results: [] });
			return new Response('no', { status: 404 });
		}) as typeof fetch;
		const hits = await metron.searchSeries('91273', '', 'k', f);
		expect(hits.map((h) => [h.id, h.note])).toEqual([[2, 'Series with Comic Vine ID 91273']]);
		expect(calls).toContain('/api/series/?cv_id=91273');
	});
});
