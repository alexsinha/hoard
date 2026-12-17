<script lang="ts">
	import { STYLE_INFO } from '$lib/types';
	let { data } = $props();

	const stat = (c: (typeof data.tiles)[number]) => {
		if (c.itemCount === 0) return 'Empty so far';
		if (c.style === 'log') return `${c.itemCount} entries`;
		if (c.style === 'owned') return `${c.quantitySum} owned across ${c.itemCount} items`;
		return `${c.haveCount} of ${c.itemCount} collected`;
	};
	const pct = (c: (typeof data.tiles)[number]) =>
		c.style === 'checklist' && c.itemCount ? Math.round((c.haveCount / c.itemCount) * 100) : c.itemCount ? 100 : 0;
</script>

<svelte:head><title>Hoard</title></svelte:head>

<div class="stack">
	<div class="spread">
		<h1>Your hoard</h1>
		<a class="btn primary" href="/c/new">+ New collection</a>
	</div>

	{#if data.tiles.length === 0}
		<div class="card stack" style="max-width: 640px">
			<h2>Start your first collection</h2>
			<p class="muted">Pick a ready-made one (theater visits, Hard Rock pins, Hellboy and more) or build your own, then import a spreadsheet.</p>
			<div><a class="btn primary" href="/c/new">Create a collection</a></div>
		</div>
	{:else}
		<div class="grid-tiles">
			{#each data.tiles as c (c.id)}
				<a class="card tile" href={`/c/${c.slug}`}>
					<span class="eyebrow" style:color={c.color}>{STYLE_INFO[c.style].label}</span>
					<span class="name">{c.name}</span>
					<span class="small" style="color: var(--text-2)">{stat(c)}</span>
					<span class="bar"><span style:width={`${pct(c)}%`} style:background={c.color}></span></span>
				</a>
			{/each}
		</div>
	{/if}

	{#if data.releases.length}
		<section class="card" style="max-width: 760px">
			<div class="spread"><h2>Coming up</h2><a class="small" href="/releases">All new releases →</a></div>
			<ul class="list">
				{#each data.releases as r (r.id)}
					<li class="spread">
						<a href={`/c/${r.collection_slug}/items/new?release=${r.id}`} title="Add to your want list">{r.title}</a>
						<span class="small muted"><span class="dot" style:background={r.collection_color}></span>{r.format} · {r.release_date ?? 'date not set'}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if data.recent.length}
		<section class="card" style="max-width: 760px">
			<h2>Recently added or changed</h2>
			<ul class="list">
				{#each data.recent as r (r.id)}
					<li class="spread">
						<a href={`/c/${r.collectionSlug}/items/${r.id}`}>{r.title}</a>
						<span class="small muted"><span class="dot" style:background={r.color}></span>{r.collectionName}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

<style>
	.tile {
		display: flex;
		flex-direction: column;
		gap: 10px;
		color: var(--text);
		text-decoration: none;
		padding: 18px;
	}
	.tile:hover {
		border-color: var(--accent);
		color: var(--text);
	}
	.name {
		font-family: var(--display);
		font-size: 20px;
		font-weight: 600;
	}
	.list {
		list-style: none;
		padding: 0;
		margin: 12px 0 0;
	}
	.list li {
		padding: 10px 0;
		border-top: 1px solid var(--border);
	}
	.dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: 6px;
	}
</style>
