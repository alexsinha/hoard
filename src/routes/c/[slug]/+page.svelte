<script lang="ts">
	import { enhance } from '$app/forms';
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
</script>

<svelte:head><title>{c.name} · Hoard</title></svelte:head>

<div class="stack">
	<div class="spread">
		<div>
			<p class="eyebrow" style:color={c.color} style="margin: 0">{STYLE_INFO[c.style].label}</p>
			<h1>{c.name}</h1>
		</div>
		<div class="row">
			{#if (c.settings as { regal?: unknown }).regal}<a class="btn" href={`/c/${c.slug}/dashboard`}>Savings dashboard</a>{/if}
			<a class="btn" href={`/c/${c.slug}/import`}>Import</a>
			<a class="btn" href={`/c/${c.slug}/export.csv`}>Export CSV</a>
			<a class="btn" href={`/c/${c.slug}/settings`} aria-label="Collection settings">⚙ Settings</a>
			<a class="btn primary" href={`/c/${c.slug}/items/new`}>+ Add</a>
		</div>
	</div>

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
				<input class="input" id="cq" name="q" value={data.q} placeholder="Filter" style="width: 200px" />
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
	{:else if data.view === 'grid'}
		<div class="grid-covers" class:compact={!data.hasPhotos}>
			{#each data.rows as r (r.id)}
				<div class="cover-wrap" class:dim={r.status === 'missing'}>
					<a class="cover" href={`/c/${c.slug}/items/${r.id}`} style:--tint={c.color} class:have={r.status === 'have'}>
						{#if r.photo}<img src={`/photos/${r.photo}`} alt="" loading="lazy" />{/if}
						<span class="ctitle">{r.title}</span>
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
	{:else}
		<div class="card scroll-x" style="padding: 0">
			<table class="data">
				<thead>
					<tr>
						{#each data.fields as f (f.key)}<th>{f.label}</th>{/each}
						{#if c.style !== 'log'}<th>Status</th><th>Qty</th>{/if}
					</tr>
				</thead>
				<tbody>
					{#each data.rows as r (r.id)}
						<tr>
							{#each r.cells as cell, i (i)}
								<td>{#if i === 0}<a href={`/c/${c.slug}/items/${r.id}`}>{r.title}</a>{:else}<span class="clip">{cell}</span>{/if}</td>
							{/each}
							{#if c.style !== 'log'}
								<td>{#if r.status}<span class={`badge ${r.status}`}>{STATUS_LABELS[r.status]}</span>{/if}</td>
								<td>{r.quantity}</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	{#if data.truncated}<p class="small muted">Showing the first 2,000. Use the filter to narrow it down.</p>{/if}
</div>

<style>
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
</style>
