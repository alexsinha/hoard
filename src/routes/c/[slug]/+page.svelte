<script lang="ts">
	import { enhance } from '$app/forms';
	import { browser } from '$app/environment';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { STATUS_LABELS, STYLE_INFO, type Status } from '$lib/types';
	let { data } = $props();

	const c = $derived(data.collection);
	const link = (changes: Record<string, string | null>) => {
		const u = new URL(page.url);
		for (const [k, v] of Object.entries(changes)) v === null ? u.searchParams.delete(k) : u.searchParams.set(k, v);
		return u.pathname + u.search;
	};
	const nextStatus: Record<Status, Status> = { have: 'missing', missing: 'want', want: 'have' };
	const maxYear = $derived(Math.max(1, ...data.years.map((y) => y.n)));

	type Row = (typeof data.rows)[number];
	const hideTitles = $derived(!!(c.settings as { hideTitleOnImage?: boolean }).hideTitleOnImage);
	const totalWeight = $derived(data.columns.reduce((t, col) => t + col.weight, 0) + (c.style !== 'log' ? 1.8 : 0));
	type Group = { key: string; label: string; n: number; rows: Row[]; children: Group[] };
	// Rows arrive sorted by group, so consecutive rows with the same keys belong together.
	const groups = $derived.by(() => {
		const top: Group[] = [];
		for (const r of data.rows) {
			let list = top;
			let g: Group | undefined;
			for (const [lvl, k] of r.groups.entries()) {
				const path = r.groups.slice(0, lvl + 1).map((x) => x.key).join('/');
				g = list[list.length - 1];
				if (!g || g.key !== path) list.push((g = { key: path, label: k.label, n: 0, rows: [], children: [] }));
				g.n++;
				list = g.children;
			}
			g?.rows.push(r);
		}
		return top;
	});
	const count = (n: number) => `${n} ${n === 1 ? data.noun[0] : data.noun[1]}`;
	// The first group starts open, with all its sub-groups; the rest start collapsed.
	// Which groups are open is kept for the browser tab, so coming back from an item finds them as you left them.
	const storeKey = (slug: string) => `hoard:open:${slug}`;
	const loadOpen = (slug: string): Record<string, boolean> => {
		if (!browser) return {};
		try {
			return JSON.parse(sessionStorage.getItem(storeKey(slug)) ?? '{}');
		} catch {
			return {};
		}
	};
	const firstSlug = (() => data.collection.slug)();
	let openSlug = firstSlug;
	let openState = $state<Record<string, boolean>>(loadOpen(firstSlug));
	$effect.pre(() => {
		if (c.slug !== openSlug) {
			openSlug = c.slug;
			openState = loadOpen(c.slug);
		}
	});
	$effect(() => {
		const json = JSON.stringify(openState);
		if (browser) sessionStorage.setItem(storeKey(openSlug), json);
	});
	// Calls fn for every group; `inFirst` is true for the first top-level group and everything inside it.
	const walk = (gs: Group[], fn: (g: Group, inFirst: boolean) => void, top = true, parentFirst = false) =>
		gs.forEach((g, i) => {
			const inFirst = top ? i === 0 : parentFirst;
			fn(g, inFirst);
			walk(g.children, fn, false, inFirst);
		});
	$effect(() => {
		walk(groups, (g, isFirst) => { if (openState[g.key] === undefined) openState[g.key] = groups.length === 1 || isFirst; });
	});
	// While posters are being fetched, refresh every 2 seconds to show progress and new posters.
	$effect(() => {
		if (!data.enrich?.running) return;
		const t = setInterval(() => invalidateAll(), 2000);
		return () => clearInterval(t);
	});

	// On phones the less-used buttons fold away behind "More".
	let moreOpen = $state(false);

	function setAll(open: boolean) {
		walk(groups, (g) => (openState[g.key] = open));
	}
</script>

{#snippet group(g: Group, depth: number)}
	<details class="grp" class:top={depth === 0} class:nested={depth > 0} bind:open={openState[g.key]}>
		<summary><span class="chev" aria-hidden="true"></span><span class="gname">{g.label}</span><span class="gcount">{count(g.n)}</span></summary>
		{#if openState[g.key]}
			{#if g.children.length}
				<div class="kids">{#each g.children as k (k.key)}{@render group(k, depth + 1)}{/each}</div>
			{:else}
				{#if depth === 0 && data.groupDeletable && g.key !== '~none'}
					<form method="POST" action="?/deleteGroup" class="gdel" use:enhance={({ cancel }) => { if (!confirm(`Delete all ${count(g.n)} in “${g.label}”? This can't be undone.`)) cancel(); }}>
						<input type="hidden" name="group" value={g.key} />
						<button class="btn small danger">Delete this {data.groupLabel.toLowerCase()} ({count(g.n)})</button>
					</form>
				{/if}
				<div class="grows">{#if data.view === 'grid'}{@render gridRows(g.rows)}{:else}{@render tableRows(g.rows)}{/if}</div>
			{/if}
		{/if}
	</details>
{/snippet}

{#snippet gridRows(rows: Row[])}
		<div class="grid-covers" class:compact={!data.hasPhotos}>
			{#each rows as r (r.id)}
				<div class="cover-wrap" class:dim={r.status === 'missing'}>
					<a class="cover" title={r.title} href={`/c/${c.slug}/items/${r.id}`} style:--tint={c.color} class:have={r.status === 'have'}>
						{#if r.photo}<img src={`/photos/${r.photo}`} alt="" loading="lazy" />{/if}
						<span class="ctitle" class:sr-only={!!r.photo && hideTitles}>{r.title}</span>
					</a>
					<div class="spread small">
						<span class="muted sub">{r.cells[1] ?? ''}</span>
						{#if r.status}
							<form method="POST" action="?/status" use:enhance>
								<input type="hidden" name="id" value={r.id} />
								<input type="hidden" name="status" value={nextStatus[r.status]} />
								<button class={`badge ${r.status} tog`} title={`Mark as ${STATUS_LABELS[nextStatus[r.status]].toLowerCase()}`}>{STATUS_LABELS[r.status]}</button>
							</form>
						{/if}
					</div>
					{#if c.style !== 'log' && r.status !== 'want'}
						<form method="POST" action="?/quantity" use:enhance class="stepper" aria-label={`How many of ${r.title}`}>
							<input type="hidden" name="id" value={r.id} />
							<button name="delta" value="-1" class="step" disabled={r.quantity === 0} aria-label={`One fewer ${r.title}`}>−</button>
							<span class="qty" aria-live="polite">{r.quantity} {r.quantity === 1 ? 'copy' : 'copies'}</span>
							<button name="delta" value="1" class="step" aria-label={`One more ${r.title}`}>+</button>
						</form>
					{/if}
				</div>
			{/each}
		</div>
{/snippet}

{#snippet tableRows(rows: Row[])}
		<div class="card scroll-x" style="padding: 0">
			<table class="data fixed" style:min-width={`${Math.max(640, totalWeight * 70)}px`}>
				<colgroup>
					{#each data.columns as col (col.label)}<col style:width={`${(col.weight / totalWeight) * 100}%`} />{/each}
					{#if c.style !== 'log'}<col style:width={`${(1.2 / totalWeight) * 100}%`} /><col style:width={`${(0.6 / totalWeight) * 100}%`} />{/if}
				</colgroup>
				<thead>
					<tr>
						{#each data.columns as col (col.label)}<th>{col.label}</th>{/each}
						{#if c.style !== 'log'}<th>Status</th><th>Qty</th>{/if}
					</tr>
				</thead>
				<tbody>
					{#each rows as r (r.id)}
						<tr>
							{#each r.cells as cell, i (i)}
								<td data-label={data.columns[i]?.label} class:blank={i > 0 && (cell === '' || cell === null || cell === undefined)}>{#if i === 0}<a href={`/c/${c.slug}/items/${r.id}`}>{r.title}</a>{:else}<span class="clip">{cell}</span>{/if}</td>
							{/each}
							{#if c.style !== 'log'}
								<td class="st">{#if r.status}<span class={`badge ${r.status}`}>{STATUS_LABELS[r.status]}</span>{/if}</td>
								<td data-label="Qty">{r.quantity}</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
{/snippet}

<svelte:head><title>{c.name} · Hoard</title></svelte:head>

<div class="stack">
	<div class="spread">
		<div>
			<p class="eyebrow" style:color={c.color} style="margin: 0">{STYLE_INFO[c.style].label}</p>
			<h1>{c.name}</h1>
		</div>
		<div class="row actions">
			<button type="button" class="btn more-btn" aria-expanded={moreOpen} onclick={() => (moreOpen = !moreOpen)}>{moreOpen ? 'Fewer' : 'More'} ▾</button>
			<div class="secondary" class:open={moreOpen}>
			{#if c.style === 'log' && data.fields.some((f) => f.type === 'date')}<a class="btn" href={`/c/${c.slug}/dashboard`}>Dashboard</a>{/if}
			{#if data.canEnrich}
				<form method="POST" action="?/enrich" use:enhance>
					<button class="btn" disabled={data.enrich?.running} title="Find each movie on TMDB and add its poster, genre, director, studio, budget and revenue">
						{data.enrich?.running ? 'Fetching posters…' : 'Fetch posters and details'}
					</button>
				</form>
			{/if}
			{#if data.isComics}
				<a class="btn" href={`/c/${c.slug}/series`}>Add a series</a>
				<form method="POST" action="?/comicDetails" use:enhance>
					<button class="btn" disabled={data.enrich?.running} title="Find each issue on Metron and add its cover, writer, dates, cover price, pages, publisher, story title, summary, UPC, IDs and links">
						{data.enrich?.running ? 'Fetching…' : 'Fetch covers and details'}
					</button>
				</form>
			{/if}
			<a class="btn" href={`/c/${c.slug}/import`}>Import</a>
			<a class="btn" href={`/c/${c.slug}/export.csv`}>Export CSV</a>
			<a class="btn" href={`/c/${c.slug}/settings`} aria-label="Collection settings">⚙ Settings</a>
			</div>
			<a class="btn primary" href={`/c/${c.slug}/items/new`}>+ Add</a>
		</div>
	</div>

	{#if data.enrich}
		{@const e = data.enrich}
		<div class="notice stack" role="status" style="gap: 6px">
			{#if e.error}
				<span>{e.error}</span>
			{:else if e.running}
				<span>{e.label}: {e.done} of {e.total} done.</span>
				<span class="bar"><span style:width={`${e.total ? (e.done / e.total) * 100 : 0}%`} style:background={c.color}></span></span>
			{:else}
				<span>Done. Updated {e.updated} of {e.total} {e.total === 1 ? 'entry' : 'entries'}.</span>
				{#if e.notFound.length}
					<details class="small"><summary>{e.notFound.length} not found. Check the spelling, then try again.</summary><p class="muted">{e.notFound.join(' · ')}</p></details>
				{/if}
			{/if}
		</div>
	{/if}

	{#if data.years.length}
		<section class="card">
			<h2>Per year</h2>
			<div class="years">
				{#each data.years as y (y.year)}
					<div class="ycol">
						<span class="small">{y.n}</span>
						<span class="ybar" style:height={`${Math.round((y.n / maxYear) * 120)}px`} style:background={c.color}></span>
						<span class="small muted">{y.year}</span>
						{#if y.avg !== null}<span class="small muted">avg {y.avg}</span>{/if}
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<div class="spread">
		<div class="row">
			{#if c.style !== 'log'}
				{#each ['all', 'have', 'want', 'missing'] as s (s)}
					<a class="pill" class:on={data.status === s} href={link({ status: s === 'all' ? null : s })}>
						{s === 'all' ? 'All' : STATUS_LABELS[s as Status]} {data.counts[s]}
					</a>
				{/each}
			{/if}
		</div>
		<div class="row">
			<form method="GET" class="row">
				{#if data.status !== 'all'}<input type="hidden" name="status" value={data.status} />{/if}
				<input type="hidden" name="view" value={data.view} />
				<label class="sr-only" for="cq">Search this collection</label>
				<input class="input filter" id="cq" name="q" value={data.q} placeholder="Filter" />
				{#each data.facets as fc (fc.key)}
					<label class="sr-only" for={`by-${fc.key}`}>{fc.label}</label>
					<select class="input facet" id={`by-${fc.key}`} name={`by_${fc.key}`} onchange={(e) => e.currentTarget.form?.requestSubmit()}>
						<option value="">Any {fc.label.toLowerCase()}</option>
						{#each fc.values as v (v.value)}<option value={v.value} selected={fc.picked.toLowerCase() === v.value.toLowerCase()}>{v.value} ({v.count})</option>{/each}
					</select>
				{/each}
				<label class="sr-only" for="sort">Sort by</label>
				<select class="input" id="sort" name="sort" style="width: auto" onchange={(e) => e.currentTarget.form?.requestSubmit()}>
					{#each data.fields as f (f.key)}
						<option value={f.key} selected={data.sort === f.key}>{f.label} ↑</option>
						<option value={`-${f.key}`} selected={data.sort === `-${f.key}`}>{f.label} ↓</option>
					{/each}
					<option value="-id" selected={data.sort === '-id'}>Newest added</option>
				</select>
			</form>
			<a class="pill" class:on={data.view === 'grid'} href={link({ view: 'grid' })}>Grid</a>
			<a class="pill" class:on={data.view === 'table'} href={link({ view: 'table' })}>Table</a>
		</div>
	</div>

	{#if data.total === 0}
		<div class="card stack" style="max-width: 600px">
			<h2>Nothing here yet</h2>
			<p class="muted">Add your first item, or bring in a spreadsheet you already keep.</p>
			<div class="row"><a class="btn primary" href={`/c/${c.slug}/items/new`}>Add an item</a><a class="btn" href={`/c/${c.slug}/import`}>Import a spreadsheet</a></div>
		</div>
	{:else if data.rows.length === 0}
		<p class="muted">Nothing matches that filter.</p>
	{:else if data.grouped}
		<div class="row">
			<button class="btn small" onclick={() => setAll(true)}>Expand all</button>
			<button class="btn small" onclick={() => setAll(false)}>Collapse all</button>
		</div>
		{#each groups as g (g.key)}{@render group(g, 0)}{/each}
	{:else if data.view === 'grid'}
		{@render gridRows(data.rows)}
	{:else}
		{@render tableRows(data.rows)}
	{/if}
	{#if data.truncated}<p class="small muted">Showing the first 2,000. Use the filter to narrow it down.</p>{/if}
</div>

<style>
	.fixed { table-layout: fixed; width: 100%; }
	.fixed td, .fixed th { overflow: hidden; text-overflow: ellipsis; }
	.grp > summary { list-style: none; display: flex; align-items: center; gap: 10px; cursor: pointer; padding: 10px 14px; border-radius: 10px; user-select: none; }
	.grp > summary::-webkit-details-marker { display: none; }
	.grp > summary:hover { background: var(--surface-2); }
	.grp.top { border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
	.grp.top > summary .gname { font-family: var(--display); font-size: 20px; font-weight: 600; }
	.grp.nested { margin: 0 8px 8px; }
	.grp.nested > summary .gname { font-weight: 600; }
	.grows { margin: 4px 12px 12px; }
	.kids { padding-bottom: 4px; }
	.gcount { margin-left: auto; font-size: 13px; color: var(--accent-text); background: var(--accent-soft); padding: 2px 10px; border-radius: 999px; }
	.chev { width: 8px; height: 8px; border-right: 2px solid var(--muted); border-bottom: 2px solid var(--muted); transform: rotate(-45deg); transition: transform 0.15s; flex: none; }
	details[open] > summary > .chev { transform: rotate(45deg); }
	.years {
		display: flex;
		align-items: flex-end;
		gap: 16px;
		margin-top: 16px;
		overflow-x: auto;
	}
	.ycol {
		flex: 1 0 48px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}
	.ybar {
		display: block;
		width: 100%;
		max-width: 56px;
		border-radius: 6px 6px 0 0;
	}
	.cover-wrap {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.cover-wrap.dim .cover {
		opacity: 0.55;
	}
	.cover {
		position: relative;
		aspect-ratio: 2 / 3;
		border-radius: 10px;
		overflow: hidden;
		display: flex;
		align-items: flex-end;
		padding: 12px;
		text-decoration: none;
		color: #f4f2ff;
		background: color-mix(in srgb, var(--tint) 28%, #161a33);
		border: 2px solid transparent;
	}
	.compact .cover {
		aspect-ratio: auto;
		min-height: 96px;
	}
	.cover.have {
		border-color: var(--tint);
	}
	.cover img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.cover img + .ctitle {
		background: rgba(12, 14, 28, 0.75);
		padding: 4px 8px;
		border-radius: 6px;
	}
	.ctitle {
		position: relative;
		font-family: var(--display);
		font-weight: 600;
		font-size: 16px;
		line-height: 1.2;
	}
	.sub {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 60%;
	}
	.stepper {
		display: flex;
		align-items: center;
		justify-content: space-between;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--surface);
	}
	.step {
		width: 36px;
		height: 32px;
		border: 0;
		background: none;
		color: var(--text);
		font-size: 18px;
		cursor: pointer;
		border-radius: 8px;
	}
	.step:hover:not(:disabled) {
		background: var(--surface-2);
	}
	.step:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.qty {
		font-size: 13px;
		color: var(--text-2);
	}
	.tog {
		border: 0;
		cursor: pointer;
		font-family: inherit;
		min-height: 28px;
	}
	.clip {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		max-width: 420px;
	}
	.filter { width: 200px; }
	.more-btn { display: none; }
	.secondary { display: contents; }
	@media (max-width: 599px) {
		.actions { width: 100%; flex-wrap: wrap; }
		.actions .primary { margin-left: auto; }
		.more-btn { display: inline-flex; }
		.secondary { display: none; }
		.secondary.open { display: flex; flex-wrap: wrap; gap: 8px; width: 100%; order: 3; }
		.filter { width: auto; flex: 1 1 140px; min-width: 0; }
	}
	@media (max-width: 767px) {
		/* Tables become a list: the name on top, the other columns as small labelled values below. */
		table.data { min-width: 0 !important; table-layout: auto; }
		table.data colgroup, table.data thead { display: none; }
		table.data tr { display: flex; flex-wrap: wrap; gap: 2px 14px; padding: 10px 14px; border-bottom: 1px solid var(--border); }
		table.data td { display: block; padding: 0; border: 0; font-size: 13px; color: var(--text-2); max-width: 100%; }
		table.data td:first-child { flex-basis: 100%; font-size: 15px; color: var(--text); }
		table.data td:first-child { flex: 1 1 100%; }
		table.data td[data-label]:not(:first-child)::before { content: attr(data-label) ' '; color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
		table.data td.blank { display: none; }
		table.data .clip { white-space: normal; }
	}
	.gdel { display: flex; justify-content: flex-end; margin: 4px 0 10px; }
	.facet { width: auto; max-width: 220px; }
	@media (max-width: 599px) { .facet { flex: 1 1 140px; max-width: none; } }
</style>
