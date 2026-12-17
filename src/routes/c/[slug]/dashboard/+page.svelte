<script lang="ts">
	import { money } from '$lib/regal';
	import YearChips from '$lib/components/charts/YearChips.svelte';
	import Columns from '$lib/components/charts/Columns.svelte';
	import BarList from '$lib/components/charts/BarList.svelte';
	let { data } = $props();
	const c = $derived(data.collection);
	type Visit = (typeof data.visits)[number];

	const allYears = $derived([...new Set(data.visits.map((v) => v.date.slice(0, 4)))].sort());
	// Each chart keeps its own choice of years; an empty list means every year.
	let pick = $state<Record<string, string[]>>({});
	const sel = (id: string) => pick[id] ?? [];
	const visitsFor = (id: string): Visit[] => {
		const ys = sel(id);
		return ys.length ? data.visits.filter((v) => ys.includes(v.date.slice(0, 4))) : data.visits;
	};
	const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

	/** Counts visits per name (a visit can count toward several genres), with the average of your ratings. */
	function tally(vs: Visit[], names: (v: Visit) => string[], top = 10) {
		const m = new Map<string, { n: number; r: number[] }>();
		for (const v of vs)
			for (const name of names(v)) {
				const e = m.get(name) ?? { n: 0, r: [] };
				e.n++;
				if (v.rating !== null) e.r.push(v.rating);
				m.set(name, e);
			}
		return [...m.entries()]
			.sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
			.slice(0, top)
			.map(([label, e]) => ({ label, value: e.n, note: e.r.length ? `avg ${avg(e.r)}` : '' }));
	}

	const hours = $derived.by(() => {
		const vs = visitsFor('hours').filter((v) => v.time);
		const counts = new Map<number, number>();
		for (const v of vs) {
			const h = Number(v.time!.slice(0, 2));
			counts.set(h, (counts.get(h) ?? 0) + 1);
		}
		const hs = [...counts.keys()];
		if (!hs.length) return [];
		const lo = Math.min(...hs), hi = Math.max(...hs);
		const fmt = (h: number) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);
		return Array.from({ length: hi - lo + 1 }, (_, i) => ({ label: fmt(lo + i), value: counts.get(lo + i) ?? 0 }));
	});
	const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
	const weekdays = $derived.by(() => {
		const counts = Array(7).fill(0);
		for (const v of visitsFor('days')) counts[(new Date(v.date + 'T12:00:00').getDay() + 6) % 7]++;
		return DAYS.map((label, i) => ({ label, value: counts[i] }));
	});
	const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	const months = $derived.by(() => {
		const counts = Array(12).fill(0);
		for (const v of visitsFor('months')) counts[Number(v.date.slice(5, 7)) - 1]++;
		return MONTHS.map((label, i) => ({ label, value: counts[i] }));
	});
	const scores = $derived.by(() => {
		const vs = visitsFor('scores').filter((v) => v.rating !== null);
		const counts = Array(11).fill(0);
		for (const v of vs) counts[Math.min(10, Math.max(0, Math.round(v.rating!)))]++;
		return { items: counts.map((value, i) => ({ label: String(i), value })), avg: avg(vs.map((v) => v.rating!)), n: vs.length };
	});
	const ORDER = ['G', 'PG', 'PG-13', 'R', 'NC-17', 'NR'];
	const rated = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const v of visitsFor('rated')) if (v.rated) counts.set(v.rated, (counts.get(v.rated) ?? 0) + 1);
		const keys = [...counts.keys()].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
		return keys.map((label) => ({ label, value: counts.get(label)! }));
	});
	const directors = $derived(tally(visitsFor('directors'), (v) => v.directors));
	const studios = $derived(tally(visitsFor('studios'), (v) => v.studios));
	const genres = $derived(tally(visitsFor('genres'), (v) => v.genres, 12));
	const theaters = $derived(tally(visitsFor('theaters'), (v) => (v.theater ? [v.theater] : [])));
	const best = $derived(
		[...visitsFor('best')]
			.filter((v) => v.rating !== null)
			.sort((a, b) => b.rating! - a.rating! || b.date.localeCompare(a.date))
			.slice(0, 10)
	);
	const repeats = $derived.by(() => {
		const m = new Map<string, Visit[]>();
		for (const v of visitsFor('repeats')) m.set(v.title.toLowerCase(), [...(m.get(v.title.toLowerCase()) ?? []), v]);
		return [...m.values()].filter((vs) => vs.length > 1).sort((a, b) => b.length - a.length).slice(0, 10);
	});
	const time = $derived.by(() => {
		const vs = visitsFor('time');
		const mins = vs.map((v) => v.runtime).filter((x): x is number => x !== null);
		const a = avg(mins);
		return { visits: vs.length, hours: Math.round(mins.reduce((x, y) => x + y, 0) / 60), avgRun: a === null ? null : Math.round(a), known: mins.length };
	});

	const day = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	const maxYear = $derived(Math.max(1, ...data.years.map((y) => y.visits)));
	const needDetails = 'Use “Fetch posters and details” on the collection page to fill this in.';
</script>

<svelte:head><title>{c.name} dashboard · Hoard</title></svelte:head>

{#snippet card(id: string, title: string, sub: string, body: import('svelte').Snippet, wide = false)}
	<section class="card chart" class:wide>
		<header>
			<div><h2>{title}</h2>{#if sub}<p class="small muted">{sub}</p>{/if}</div>
			{#if allYears.length > 1}<YearChips years={allYears} bind:selected={() => sel(id), (v) => (pick[id] = v)} label={title} />{/if}
		</header>
		{@render body()}
	</section>
{/snippet}

<div class="stack" style="max-width: 1200px">
	<p class="small"><a href={`/c/${c.slug}`}>← {c.name}</a></p>
	<div class="spread">
		<h1>{c.name} dashboard</h1>
		<a class="btn small" href={`/c/${c.slug}/settings`}>Plan prices</a>
	</div>

	{#if !data.visits.length}
		<div class="card"><p class="muted">No visits logged yet.</p></div>
	{:else}
		{#if data.hasPrices && data.year}
			<div class="kpis">
				<div class="card kpi">
					<span class="eyebrow muted">Regal Unlimited saved in {data.year.year}</span>
					<span class="big" class:neg={data.year.saved < 0}>{money(data.year.saved)}</span>
					<span class="small muted">{money(data.year.value)} in tickets, {money(data.year.fee)} in plan fees</span>
				</div>
				<div class="card kpi">
					<span class="eyebrow muted">Visits in {data.year.year}</span>
					<span class="big">{data.year.visits}</span>
					<span class="small muted">{data.year.visits ? `About $${(data.year.fee / data.year.visits).toFixed(2)} a movie on the plan` : ''}</span>
				</div>
				<div class="card kpi">
					<span class="eyebrow muted">Saved since you started</span>
					<span class="big" class:neg={data.total.saved < 0}>{money(data.total.saved)}</span>
					<span class="small muted">{data.total.visits} visits in all</span>
				</div>
			</div>
			<section class="card stack">
				<div class="spread">
					<h2>Savings by year</h2>
					<nav class="row" aria-label="Year for the cards above">
						{#each data.years as y (y.year)}<a class="pill" class:on={y.year === data.year.year} href={`?year=${y.year}`}>{y.year}</a>{/each}
					</nav>
				</div>
				<div class="scroll-x">
					<table class="data">
						<thead><tr><th>Year</th><th>Visits</th><th style="width: 30%"><span class="sr-only">Chart</span></th><th>Tickets would cost</th><th>Plan cost</th><th>Saved</th></tr></thead>
						<tbody>
							{#each [...data.years].reverse() as y (y.year)}
								<tr>
									<td><a href={`?year=${y.year}`}>{y.year}</a></td>
									<td>{y.visits}</td>
									<td><span class="bar"><span style:width={`${(y.visits / maxYear) * 100}%`} style:background={c.color}></span></span></td>
									<td>{money(y.value)}</td>
									<td>{money(y.fee)}</td>
									<td class:neg={y.saved < 0}><strong>{money(y.saved)}</strong></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{/if}

		<div class="grid">
			{#snippet monthsBody()}<Columns items={months} color={c.color} />{/snippet}
			{@render card('months', 'Visits by month', 'Which months you go most', monthsBody, true)}

			{#snippet hoursBody()}
				{#if hours.length}<Columns items={hours} color={c.color} />{:else}<p class="small muted">No show times logged.</p>{/if}
			{/snippet}
			{@render card('hours', 'Show times', 'When the movie started', hoursBody)}

			{#snippet daysBody()}<Columns items={weekdays} color={c.color} />{/snippet}
			{@render card('days', 'Day of the week', '', daysBody)}

			{#snippet scoresBody()}
				{#if scores.n}<Columns items={scores.items} color={c.color} unit="movies" />{:else}<p class="small muted">No ratings yet.</p>{/if}
			{/snippet}
			{@render card('scores', `Your ${data.ratingLabel.toLowerCase()}s`, scores.avg !== null ? `Average ${scores.avg} out of 10 across ${scores.n} movies` : '', scoresBody)}

			{#snippet ratedBody()}
				{#if rated.length}<Columns items={rated} color={c.color} />{:else}<p class="small muted">{needDetails}</p>{/if}
			{/snippet}
			{@render card('rated', 'Film ratings', 'G, PG, PG-13, R…', ratedBody)}

			{#snippet timeBody()}
				<div class="tiles">
					<div><span class="big">{time.visits}</span><span class="small muted">movies</span></div>
					<div><span class="big">{time.known ? time.hours : '–'}</span><span class="small muted">hours watching{time.known && time.known < time.visits ? ` (${time.known} with a known runtime)` : ''}</span></div>
					<div><span class="big">{time.avgRun ?? '–'}</span><span class="small muted">minutes on average</span></div>
				</div>
			{/snippet}
			{@render card('time', 'Time in the theater', '', timeBody)}

			{#snippet directorsBody()}<BarList items={directors} color={c.color} empty={needDetails} />{/snippet}
			{@render card('directors', 'Directors', 'Most-seen, with your average rating', directorsBody)}

			{#snippet studiosBody()}<BarList items={studios} color={c.color} empty={needDetails} />{/snippet}
			{@render card('studios', 'Studios', 'Most-seen, with your average rating', studiosBody)}

			{#snippet genresBody()}<BarList items={genres} color={c.color} empty={needDetails} />{/snippet}
			{@render card('genres', 'Genres', 'A movie counts toward each of its genres', genresBody)}

			{#snippet bestBody()}
				{#if best.length}
					<ol class="ranked">
						{#each best as v (v.id)}<li><a href={`/c/${c.slug}/items/${v.id}`}>{v.title}</a><span class="small muted">{day(v.date)}</span><strong>{v.rating}</strong></li>{/each}
					</ol>
				{:else}<p class="small muted">No ratings yet.</p>{/if}
			{/snippet}
			{@render card('best', 'Your highest rated', '', bestBody)}

			{#snippet repeatsBody()}
				{#if repeats.length}
					<ol class="ranked">
						{#each repeats as vs (vs[0].id)}<li><a href={`/c/${c.slug}/items/${vs[0].id}`}>{vs[0].title}</a><span class="small muted">{vs.map((v) => day(v.date)).join(', ')}</span><strong>{vs.length}×</strong></li>{/each}
					</ol>
				{:else}<p class="small muted">No movie seen twice in these years.</p>{/if}
			{/snippet}
			{@render card('repeats', 'Seen more than once', '', repeatsBody)}

			{#if data.visits.some((v) => v.theater)}
				{#snippet theatersBody()}<BarList items={theaters} color={c.color} />{/snippet}
				{@render card('theaters', 'Theaters', '', theatersBody)}
			{/if}
		</div>
		{#if !data.hasDetails}<p class="small muted">Film ratings, runtime, directors, studios and genres fill in after you run “Fetch posters and details” on the collection page.</p>{/if}
	{/if}
</div>

<style>
	.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
	.kpi { display: flex; flex-direction: column; gap: 6px; padding: 18px; }
	.big { font-family: var(--display); font-size: 32px; font-weight: 600; color: var(--text); line-height: 1.1; }
	.neg { color: #ff8fa3; }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 460px), 1fr)); gap: 12px; }
	.chart { display: flex; flex-direction: column; gap: 14px; }
	.chart.wide { grid-column: 1 / -1; }
	.chart header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
	.chart h2 { margin: 0; font-size: 17px; }
	.chart header p { margin: 2px 0 0; }
	.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
	.tiles div { display: flex; flex-direction: column; gap: 4px; }
	.ranked { margin: 0; padding-left: 1.4em; display: grid; gap: 6px; font-size: 13px; }
	.ranked li { display: grid; grid-template-columns: minmax(0, 1fr) auto 2.5rem; gap: 10px; align-items: baseline; }
	.ranked li a { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.ranked li .muted { max-width: 14rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.ranked strong { text-align: right; font-variant-numeric: tabular-nums; }
</style>
