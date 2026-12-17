<script lang="ts">
	import { enhance } from '$app/forms';
	let { data, form } = $props();
	let filter = $state<'all' | 'Single issue' | 'Trade paperback' | 'Book'>('all');
	let checking = $state(false);
	const shown = $derived(data.releases.filter((r) => filter === 'all' || r.format === filter));
	const day = (d: string | null) =>
		d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date not set';
	const today = new Date().toISOString().slice(0, 10);
</script>

<svelte:head><title>New releases · Hoard</title></svelte:head>

<div class="stack" style="max-width: 980px">
	<div class="spread">
		<h1>New releases</h1>
		<form method="POST" action="?/check" use:enhance={() => { checking = true; return async ({ update }) => { await update(); checking = false; }; }}>
			<button class="btn primary" disabled={checking}>{checking ? 'Checking…' : 'Check now'}</button>
		</form>
	</div>
	<p class="muted small">
		Hoard checks Metron and Hardcover every night for the series each collection watches (set that in a collection's settings).
		{#if data.lastCheck}Last checked {new Date(data.lastCheck).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}.{/if}
	</p>
	{#if form?.checked && data.lastReport}
		<div class="notice small" role="status">{#each data.lastReport.split('\n') as line, i (i)}<div>{line}</div>{/each}</div>
	{/if}

	<div class="row">
		{#each [['all', 'Everything'], ['Single issue', 'Single issues'], ['Trade paperback', 'Trades'], ['Book', 'Books']] as [v, label] (v)}
			<button class="pill" class:on={filter === v} aria-pressed={filter === v} onclick={() => (filter = v as typeof filter)}>{label}</button>
		{/each}
		<a class="small" style="margin-left: auto" href={data.showDismissed ? '/releases' : '/releases?all=1'}>{data.showDismissed ? 'Hide dismissed' : 'Show dismissed'}</a>
	</div>

	{#if shown.length === 0}
		<div class="card"><p class="muted">Nothing coming up yet. Add your Metron and Hardcover keys in <a href="/settings#keys">Settings</a>, then press Check now.</p></div>
	{:else}
		<ul class="rel">
			{#each shown as r (r.id)}
				<li class="card" class:dim={r.state === 'dismissed'}>
					{#if r.cover_url}<img src={r.cover_url} alt="" loading="lazy" referrerpolicy="no-referrer" />{:else}<span class="nocover"></span>{/if}
					<div class="body">
						<span class="eyebrow" style:color={r.collection_color}>{r.collection_name}</span>
						<strong>{r.title}</strong>
						<span class="small muted">{r.format} · {r.release_date && r.release_date <= today ? 'Out' : 'Due'} {day(r.release_date)}</span>
						<div class="row actions">
							{#if r.state === 'want'}
								<span class="badge want">On your want list</span>
							{:else}
								<a class="btn small primary" href={`/c/${r.collection_slug}/items/new?release=${r.id}`}>Want it</a>
								<form method="POST" action="?/state" use:enhance>
									<input type="hidden" name="id" value={r.id} />
									<input type="hidden" name="state" value={r.state === 'dismissed' ? 'new' : 'dismissed'} />
									<button class="btn small">{r.state === 'dismissed' ? 'Bring back' : 'Dismiss'}</button>
								</form>
							{/if}
						</div>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.rel { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
	.rel li { display: flex; gap: 14px; padding: 14px; }
	.rel img, .nocover { width: 72px; height: 108px; object-fit: cover; border-radius: 6px; background: var(--surface-2); flex: none; }
	.body { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
	.actions { margin-top: auto; padding-top: 6px; }
	.dim { opacity: 0.55; }
</style>
