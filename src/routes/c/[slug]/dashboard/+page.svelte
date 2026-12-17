<script lang="ts">
	import { money } from '$lib/regal';
	let { data } = $props();
	const c = $derived(data.collection);
	const maxVisits = $derived(Math.max(1, ...(data.year?.months ?? []).map((m) => m.visits)));
	const maxYear = $derived(Math.max(1, ...data.years.map((y) => y.visits)));
	const monthName = (m: string) => new Date(m + '-15T12:00:00').toLocaleDateString('en-US', { month: 'short' });
	const perVisit = $derived(data.year && data.year.visits ? data.year.fee / data.year.visits : null);
</script>

<svelte:head><title>{c.name} dashboard · Hoard</title></svelte:head>

<div class="stack" style="max-width: 1000px">
	<p class="small"><a href={`/c/${c.slug}`}>← {c.name}</a></p>
	<div class="spread">
		<h1>Regal Unlimited</h1>
		<a class="btn small" href={`/c/${c.slug}/settings`}>Plan prices</a>
	</div>

	{#if !data.hasPrices}
		<div class="card">
			<p class="muted">Add your plan's monthly fee and usual ticket price in <a href={`/c/${c.slug}/settings`}>this collection's settings</a> to see what you've saved.</p>
		</div>
	{:else if !data.year}
		<div class="card"><p class="muted">No visits logged yet.</p></div>
	{:else}
		<div class="kpis">
			<div class="card kpi">
				<span class="eyebrow muted">Saved in {data.year.year}</span>
				<span class="big" class:neg={data.year.saved < 0}>{money(data.year.saved)}</span>
				<span class="small muted">{money(data.year.value)} in tickets, {money(data.year.fee)} in plan fees</span>
			</div>
			<div class="card kpi">
				<span class="eyebrow muted">Visits in {data.year.year}</span>
				<span class="big">{data.year.visits}</span>
				<span class="small muted">{perVisit !== null ? `About $${perVisit.toFixed(2)} a movie on the plan` : ''}</span>
			</div>
			<div class="card kpi">
				<span class="eyebrow muted">Saved since you started</span>
				<span class="big" class:neg={data.total.saved < 0}>{money(data.total.saved)}</span>
				<span class="small muted">{data.total.visits} visits in all</span>
			</div>
		</div>

		<section class="card stack">
			<div class="spread">
				<h2>Visits per month</h2>
				<nav class="row" aria-label="Year">
					{#each data.years as y (y.year)}
						<a class="pill" class:on={y.year === data.year.year} href={`?year=${y.year}`}>{y.year}</a>
					{/each}
				</nav>
			</div>
			<div class="months">
				{#each data.year.months as m (m.month)}
					<div class="mcol" title={`${m.visits} visits, saved ${money(m.saved)}`}>
						<span class="small">{m.visits || ''}</span>
						<span class="mbar" style:height={`${(m.visits / maxVisits) * 140}px`} class:loss={m.saved < 0}></span>
						<span class="small muted">{monthName(m.month)}</span>
					</div>
				{/each}
			</div>
			<p class="small muted"><span class="key"></span>saved money that month <span class="key loss"></span>the plan cost more than the tickets would have</p>
		</section>

		<section class="card stack">
			<h2>By year</h2>
			<div class="scroll-x">
				<table class="data">
					<thead>
						<tr><th>Year</th><th>Visits</th><th style="width: 30%"><span class="sr-only">Chart</span></th><th>Tickets would cost</th><th>Plan cost</th><th>Saved</th></tr>
					</thead>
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
</div>

<style>
	.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
	.kpi { display: flex; flex-direction: column; gap: 6px; padding: 18px; }
	.big { font-family: var(--display); font-size: 34px; font-weight: 600; color: var(--accent-text); }
	.neg { color: #ff8fa3; }
	.months { display: grid; grid-template-columns: repeat(12, 1fr); gap: 8px; align-items: end; height: 190px; }
	.mcol { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 4px; height: 100%; }
	.mbar { width: 100%; max-width: 38px; min-height: 2px; border-radius: 6px 6px 2px 2px; background: linear-gradient(180deg, #8b7bff, #4f7cff); }
	.mbar.loss { background: #3a3f66; }
	.key { display: inline-block; width: 10px; height: 10px; border-radius: 3px; background: #8b7bff; margin: 0 4px 0 8px; vertical-align: middle; }
	.key.loss { background: #3a3f66; }
</style>
