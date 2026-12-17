<script lang="ts">
	let { data, form } = $props();
	const c = $derived(data.collection);
	let have = $state<Record<number, boolean>>({});
	const fresh = $derived(data.issues.filter((i) => !i.inCollection));
	const haveCount = $derived(fresh.filter((i) => have[i.id]).length);
	const setAll = (v: boolean) => fresh.forEach((i) => (have[i.id] = v));
	const day = (d: string | null) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '');
	let busy = $state(false);
</script>

<svelte:head><title>{data.series?.displayName ?? 'Series'} · {c.name} · Hoard</title></svelte:head>

<div class="stack" style="max-width: 900px">
	<p class="small"><a href={`/c/${c.slug}/series`}>← Find another series</a></p>
	{#if data.error || !data.series}
		<p class="error" role="alert">{data.error || 'Series not found.'}</p>
	{:else}
		{@const s = data.series}
		<div>
			<h1 style="margin-bottom: 4px">{s.displayName}</h1>
			<p class="muted">{[s.publisher, s.type, s.yearBegan ? `${s.yearBegan}${s.yearEnd ? `–${s.yearEnd}` : ''}` : '', `${data.issues.length} issues`].filter(Boolean).join(' · ')}{#if s.url} · <a href={s.url} target="_blank" rel="noreferrer noopener">Metron</a>{/if}</p>
		</div>
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

		<form method="POST" action="?/add" class="stack" onsubmit={() => (busy = true)}>
			<div class="card stack">
				<div class="spread">
					<div>
						<h2 style="margin: 0">Which issues do you have?</h2>
						<p class="small muted" style="margin: 4px 0 0">
							{c.style === 'owned' ? 'Only the ones you tick are added.' : 'Every issue is added; the ones you tick are marked have, the rest missing.'}
						</p>
					</div>
					<div class="row">
						<button type="button" class="btn small" onclick={() => setAll(true)}>Tick all</button>
						<button type="button" class="btn small" onclick={() => setAll(false)}>Clear</button>
					</div>
				</div>
				<ul class="issues">
					{#each data.issues as i (i.id)}
						<li class:done={i.inCollection}>
							<label>
								{#if i.inCollection}
									<span class="badge have" title="Already in this collection">In</span>
								{:else}
									<input type="checkbox" name="have" value={i.id} bind:checked={have[i.id]} />
								{/if}
								<span class="num">#{i.number}</span>
								<span class="nm">{i.name && !i.name.includes(`#${i.number}`) ? i.name : ''}</span>
								<span class="small muted">{day(i.coverDate)}</span>
							</label>
						</li>
					{/each}
				</ul>
			</div>
			<div class="row">
				<button class="btn primary" disabled={busy || fresh.length === 0}>
					{busy ? 'Adding…' : fresh.length === 0 ? 'All issues are already here' : c.style === 'owned' ? `Add ${haveCount} issues` : `Add ${fresh.length} issues (${haveCount} you have)`}
				</button>
				<span class="small muted">Writer, prices, pages, UPC, summaries and covers fill in afterwards, a few issues a minute.</span>
			</div>
		</form>
	{/if}
</div>

<style>
	.issues { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 2px 16px; }
	.issues label { display: grid; grid-template-columns: 28px 3.5rem 1fr auto; gap: 8px; align-items: center; padding: 6px 4px; border-radius: 6px; cursor: pointer; }
	.issues label:hover { background: var(--surface-2); }
	.issues input { width: 18px; height: 18px; accent-color: var(--accent); }
	.done { opacity: 0.6; }
	.num { font-variant-numeric: tabular-nums; font-weight: 600; }
	.nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 13px; color: var(--text-2); }
</style>
