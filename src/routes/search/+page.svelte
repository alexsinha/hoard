<script lang="ts">
	import { STATUS_LABELS } from '$lib/types';
	let { data } = $props();
</script>

<svelte:head><title>Search · Hoard</title></svelte:head>

<div class="stack" style="max-width: 760px">
	<h1>{data.q ? `Results for “${data.q}”` : 'Search'}</h1>
	{#if data.q && !data.results.length}
		<p class="muted">Nothing in your collections matches that.</p>
	{:else}
		<ul class="list">
			{#each data.results as r (r.id)}
				<li class="spread">
					<a href={`/c/${r.collectionSlug}/items/${r.id}`}>{r.title}</a>
					<span class="row small">
						{#if r.status}<span class={`badge ${r.status}`}>{STATUS_LABELS[r.status]}</span>{/if}
						<span class="muted"><span class="dot" style:background={r.color}></span>{r.collectionName}</span>
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.list {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.list li {
		padding: 12px 0;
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
