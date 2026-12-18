<script lang="ts">
	let { data } = $props();
	const c = $derived(data.collection);
	const ALL_PUBLISHERS = ['Marvel', 'DC Comics', 'Dark Horse Comics', 'Image', 'IDW Publishing', 'BOOM! Studios', 'Dynamite Entertainment', 'Titan Comics'];
	const PUBLISHERS = $derived(data.limit.publishers.length ? data.limit.publishers : ALL_PUBLISHERS);
	const limitText = $derived(
		[
			data.limit.contains && `names containing “${data.limit.contains}”`,
			data.limit.publishers.length && `from ${data.limit.publishers.join(', ')}`,
			data.limit.sinceYear && `started in ${data.limit.sinceYear} or later`
		]
			.filter(Boolean)
			.join(', ')
	);
</script>

<svelte:head><title>Add a series · {c.name} · Hoard</title></svelte:head>

<div class="stack" style="max-width: 900px">
	<p class="small"><a href={`/c/${c.slug}`}>← {c.name}</a></p>
	<h1>Add a series</h1>
	<p class="muted">Find a series on Metron, then add every issue and tick the ones you have.</p>

	{#if limitText && !/^\s*(?:metron|m|cv|comic\s*vine)?\s*(?:id)?\s*[:#]?\s*\d+\s*$/i.test(data.q) && !/comicvine\./i.test(data.q)}
		<p class="small muted">Only showing series {limitText}. Change this in <a href={`/c/${c.slug}/settings#lookups`}>collection settings</a>.</p>
	{/if}

	{#if !data.hasKey}
		<div class="notice">Add your Metron login in <a href="/settings#keys">Settings</a> first.</div>
	{/if}

	<form method="GET" class="card search">
		<div class="field grow">
			<label for="q">Series name or ID</label>
			<input class="input" id="q" name="q" value={data.q} placeholder="e.g. Star Wars, Hellboy, or an ID: metron 1234, cv 5678" required disabled={!data.hasKey} />
		</div>
		<div class="field">
			<label for="publisher">Publisher</label>
			<input class="input" id="publisher" name="publisher" value={data.publisher} list="publishers" placeholder={data.limit.publishers.length ? "Any allowed publisher" : "Any publisher"} disabled={!data.hasKey} />
			<datalist id="publishers">{#each PUBLISHERS as p (p)}<option value={p}></option>{/each}</datalist>
		</div>
		<button class="btn primary" disabled={!data.hasKey}>Search</button>
	</form>

	{#if data.error}<p class="error" role="alert">{data.error}</p>{/if}
	{#if data.q && data.hasKey && !data.error}
		{#if data.results.length}
			<ul class="series">
				{#each data.results as s (s.id)}
					<li>
						<a class="card" href={`/c/${c.slug}/series/${s.id}`}>
							<strong>{s.name}</strong>
							<span class="small muted">{[s.issueCount !== null ? `${s.issueCount} issues` : '', 'See issues →'].filter(Boolean).join(' · ')}</span>
						</a>
					</li>
				{/each}
			</ul>
			{#if data.results.length >= 50}<p class="small muted">Showing the first 50. Add a publisher or more of the name to narrow it down.</p>{/if}
		{:else}
			<p class="muted">No series found for “{data.q}”{data.publisher ? ` from ${data.publisher}` : ''}.</p>
		{/if}
	{/if}
</div>

<style>
	.search { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
	.grow { flex: 1 1 260px; }
	.series { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
	.series a { display: flex; flex-direction: column; gap: 4px; color: var(--text); text-decoration: none; padding: 14px 16px; }
	.series a:hover { border-color: var(--accent); }
</style>
