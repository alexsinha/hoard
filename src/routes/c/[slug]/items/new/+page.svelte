<script lang="ts">
	import ItemForm from '$lib/components/ItemForm.svelte';
	let { data, form } = $props();
	const base = $derived(`/c/${data.collection.slug}/items/new`);
</script>

<svelte:head><title>Add to {data.collection.name} · Hoard</title></svelte:head>

<div class="stack" style="max-width: 860px">
	<p class="small"><a href={`/c/${data.collection.slug}`}>← {data.collection.name}</a></p>
	<h1>Add to {data.collection.name}</h1>

	{#if data.lookup}
		<section class="card stack">
			<form method="GET" class="lookup" role="search">
				<label class="sr-only" for="q">Look up on {data.lookup.name}</label>
				<input class="input" id="q" name="q" value={data.q} placeholder={`Look up on ${data.lookup.name}, e.g. ${data.lookup.source === 'tmdb' ? 'Alien 1979' : data.lookup.source === 'metron' ? 'Hellboy 3, metron 8335 or cv 731978' : 'Thrawn'}`} disabled={!data.lookup.hasKey} />
				{#if data.lookup.source === 'metron'}
					<label class="sr-only" for="writer">Writer</label>
					<input class="input writer" id="writer" name="writer" value={data.writer} placeholder="Writer (optional)" disabled={!data.lookup.hasKey} />
				{/if}
				<button class="btn primary" disabled={!data.lookup.hasKey}>Look up</button>
			</form>
			{#if !data.lookup.hasKey}
				<p class="small muted">Add your {data.lookup.name} key in <a href="/settings#keys">Settings</a> to fill this form in from {data.lookup.name}.</p>
			{/if}
			{#if data.lookupError}<p class="error" role="alert">{data.lookupError}</p>{/if}
			{#if (data.q || data.writer) && !data.lookupError && !data.results.length && !data.picked}
				<p class="small muted">Nothing found for “{[data.q, data.writer && `by ${data.writer}`].filter(Boolean).join(' ')}”. Try fewer words, or fill the form in yourself.</p>
			{/if}
			{#if data.results.length}
				<ul class="results">
					{#each data.results as r (r.sourceId)}
						<li>
							<a href={`${base}?q=${encodeURIComponent(data.q)}${data.writer ? `&writer=${encodeURIComponent(data.writer)}` : ''}&pick=${encodeURIComponent(r.sourceId)}`}>
								{#if r.coverUrl}<img src={r.coverUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />{:else}<span class="nocover"></span>{/if}
								<span><strong>{r.title}</strong><br /><span class="small muted">{r.format} · {r.subtitle}</span>{#if r.existing}<br /><span class="badge have">Already in your collection</span>{/if}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
			{#if data.picked}
				{#if data.picked.existing}
					<p class="notice" role="alert"><strong>{data.picked.title}</strong> is already in this collection. <a href={`/c/${data.collection.slug}/items/${data.picked.existing}`}>Open it</a> to change it, or save below to add a second copy.</p>
				{:else}
					<p class="notice">Filled in from {data.lookup.name}: <strong>{data.picked.title}</strong>. Check it over, then save. <a href={base}>Start over</a></p>
				{/if}
			{/if}
		</section>
	{/if}

	{#key data.picked?.sourceId}
		<ItemForm
			collection={data.collection}
			fields={data.fields}
			error={form?.error}
			submitLabel="Save"
			prefill={data.picked?.values}
			lookup={data.picked ? { source: data.picked.source, sourceId: data.picked.sourceId, coverUrl: data.picked.coverUrl, releaseId: data.releaseId } : null}
			defaultStatus={data.releaseId ? 'want' : undefined}
		/>
	{/key}
</div>

<style>
	.lookup { display: flex; gap: 8px; flex-wrap: wrap; }
	.lookup .input { flex: 2 1 220px; }
	.lookup .writer { flex: 1 1 160px; }
	.results { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 8px; }
	.results a { display: flex; gap: 10px; align-items: center; padding: 8px; border: 1px solid var(--border); border-radius: 10px; color: var(--text); text-decoration: none; }
	.results a:hover, .results a:focus-visible { border-color: var(--accent); background: var(--surface-2); }
	.results img, .nocover { width: 44px; height: 64px; object-fit: cover; border-radius: 4px; background: var(--surface-2); flex: none; }
</style>
