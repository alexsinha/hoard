<script lang="ts">
	let { data, form } = $props();
	let picked = $state<number[]>([]);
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
			<input class="input" id="q" name="q" value={data.q} placeholder="e.g. Star Wars, Hellboy, or an ID: 1234, cv 5678, 4050-5678" disabled={!data.hasKey} />
		</div>
		<div class="field">
			<label for="writer">Writer</label>
			<input class="input" id="writer" name="writer" value={data.writer} placeholder="e.g. Charles Soule" disabled={!data.hasKey} />
		</div>
		<div class="field">
			<label for="publisher">Publisher</label>
			<input class="input" id="publisher" name="publisher" value={data.publisher} list="publishers" placeholder={data.limit.publishers.length ? "Any allowed publisher" : "Any publisher"} disabled={!data.hasKey} />
			<datalist id="publishers">{#each PUBLISHERS as p (p)}<option value={p}></option>{/each}</datalist>
		</div>
		<button class="btn primary" disabled={!data.hasKey}>Search</button>
	</form>

	{#if data.error}<p class="error" role="alert">{data.error}</p>{/if}
	{#if (data.q || data.writer) && data.hasKey && !data.error}
		{#if data.results.length}
			<form method="POST" action="?/addMany" class="stack">
				<p class="small muted">Open a series to tick the issues you have, or tick several series here to add them all at once.</p>
				<ul class="series">
					{#each data.results as s (s.id)}
						<li class="card" class:sel={picked.includes(s.id)}>
							<label class="pick" title={`Add ${s.name}`}><input type="checkbox" name="series" value={s.id} bind:group={picked} /><span class="sr-only">Add {s.name}</span></label>
							<a href={`/c/${c.slug}/series/${s.id}`}>
								<strong>{s.name}</strong>
								{#if s.note}<span class="small" style="color: var(--accent-text)">{s.note}</span>{/if}
								<span class="small muted">{[s.issueCount !== null ? `${s.issueCount} issues` : '', 'See issues →'].filter(Boolean).join(' · ')}</span>
							</a>
						</li>
					{/each}
				</ul>
				{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
				{#if picked.length}
					<div class="addbar card">
						<strong>{picked.length} series ticked</strong>
						<label class="check small"><input type="radio" name="have" value="none" checked /> Add every issue as missing</label>
						<label class="check small"><input type="radio" name="have" value="all" /> I have every issue</label>
						<button class="btn primary">Add {picked.length} series</button>
						<button type="button" class="btn" onclick={() => (picked = [])}>Clear</button>
					</div>
				{/if}
			</form>
			{#if data.results.length >= 50}<p class="small muted">Showing the first 50. Add a publisher or more of the name to narrow it down.</p>{/if}
		{:else}
			<p class="muted">No series found{data.q ? ` for “${data.q}”` : ''}{data.writer ? ` with ${data.writer}` : ''}{data.publisher ? ` from ${data.publisher}` : ''}.</p>
		{/if}
	{/if}
</div>

<style>
	.search { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
	.grow { flex: 1 1 260px; }
	.series { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
	.series li { display: flex; align-items: stretch; padding: 0; }
	.series li.sel { border-color: var(--accent); }
	.pick { display: grid; place-items: center; padding: 0 4px 0 14px; cursor: pointer; }
	.pick input { width: 18px; height: 18px; }
	.addbar { position: sticky; bottom: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; border-color: var(--accent); box-shadow: 0 8px 30px rgb(0 0 0 / 0.4); }
	.series a { flex: 1; display: flex; flex-direction: column; gap: 4px; color: var(--text); text-decoration: none; padding: 14px 16px; }
	.series li:hover { border-color: var(--accent); }
</style>
