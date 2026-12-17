<script lang="ts">
	import CollectionForm from '$lib/components/CollectionForm.svelte';
	import { page } from '$app/state';
	import { groupOptions, groupSpec } from '$lib/grouping';
	let { data, form } = $props();
	const c = $derived(data.collection);
	type Price = { from: string; monthlyFee: number; ticketPrice: number };
	const regal = $derived((c.settings as { regal?: { prices: Price[] } }).regal);
	const currentView = $derived((c.settings as { defaultView?: string }).defaultView ?? (c.style === 'log' ? 'table' : 'grid'));
	const currentGroup = $derived.by(() => {
		const spec = groupSpec(c, data.fields);
		return spec ? (spec.mode === 'value' ? spec.field.key : `${spec.field.key}:${spec.mode}`) : '';
	});
	// svelte-ignore state_referenced_locally
	let prices = $state<Price[]>(regal ? [...regal.prices] : []);
	const settings = $derived(c.settings as { source?: string; formats?: string[]; follow?: string[]; seriesContains?: string; publishers?: string[]; sinceYear?: number });
	// svelte-ignore state_referenced_locally
	let source = $state((c.settings as { source?: string }).source ?? '');
</script>

<svelte:head><title>{c.name} settings · Hoard</title></svelte:head>

<div class="stack" style="max-width: 900px">
	<p class="small"><a href={`/c/${c.slug}`}>← {c.name}</a></p>
	<h1>Collection settings</h1>
	{#if page.url.searchParams.get('saved')}<p class="notice" role="status">Saved.</p>{/if}

	{#key c.id}
		<CollectionForm
			initial={{ name: c.name, style: c.style, color: c.color, icon: c.icon, fields: data.fields }}
			submitLabel="Save settings"
			error={form?.error}
		/>
	{/key}

	<section class="card stack">
		<h2>Display</h2>
		<p class="muted small">Split the list into collapsible sections, each showing how many it holds. For example by year and month for theater visits, or by series for comics.</p>
		{#if form?.displayError}<p class="error" role="alert">{form.displayError}</p>{/if}
		{#if form?.displaySaved}<p class="notice" role="status">Saved.</p>{/if}
		<form method="POST" action="?/display" class="row" style="align-items: flex-end">
			<div class="field" style="min-width: 280px">
				<label for="groupBy">Group by</label>
				<select class="input" id="groupBy" name="groupBy">
					{#each groupOptions(data.fields) as o (o.value)}<option value={o.value} selected={o.value === currentGroup}>{o.label}</option>{/each}
				</select>
			</div>
			<div class="field">
				<label for="defaultView">Show as</label>
				<select class="input" id="defaultView" name="defaultView">
					<option value="grid" selected={currentView === 'grid'}>Grid</option>
					<option value="table" selected={currentView === 'table'}>Table</option>
				</select>
			</div>
			<label class="check" style="padding-bottom: 10px"><input type="checkbox" name="hideTitleOnImage" checked={!!(c.settings as { hideTitleOnImage?: boolean }).hideTitleOnImage} /> Hide the title on items that have a picture</label>
			<button class="btn primary">Save</button>
		</form>
	</section>

	<section class="card stack" id="lookups">
		<h2>Lookups and new releases</h2>
		<p class="muted small">Where Hoard looks things up when you add an item, and which new releases it watches for.</p>
		{#if form?.lookupsSaved}<p class="notice" role="status">Saved.</p>{/if}
		<form method="POST" action="?/lookups" class="stack">
			<div class="field" style="max-width: 320px">
				<label for="source">Look things up on</label>
				<select class="input" id="source" name="source" bind:value={source}>
					<option value="">Nothing (fill in by hand)</option>
					<option value="tmdb">TMDB (movies)</option>
					<option value="metron">Metron (comics)</option>
					<option value="hardcover">Hardcover (books)</option>
				</select>
			</div>
			{#if source === 'metron'}
				<fieldset class="row">
					<legend class="small">Formats you collect</legend>
					<label class="pill radio"><input type="checkbox" name="formats" value="single" checked={settings.formats?.includes('single')} /> Single issues</label>
					<label class="pill radio"><input type="checkbox" name="formats" value="trade" checked={settings.formats?.includes('trade')} /> Trades and collected editions</label>
				</fieldset>
				<fieldset class="stack limits">
					<legend class="small">Only these series (applies to lookups, Add a series and new releases; leave blank for any)</legend>
					<div class="row wrap">
						<div class="field">
							<label for="seriesContains">Series name contains</label>
							<input class="input" id="seriesContains" name="seriesContains" value={settings.seriesContains ?? ''} placeholder="e.g. Star Wars" />
						</div>
						<div class="field">
							<label for="sinceYear">Series started in or after</label>
							<input class="input" id="sinceYear" name="sinceYear" type="number" min="1900" max="2100" value={settings.sinceYear || ''} placeholder="e.g. 2015" style="max-width: 140px" />
						</div>
					</div>
					<div class="field">
						<label for="publishers">Publishers (one per line, up to 6)</label>
						<textarea class="input" id="publishers" name="publishers" rows="2" placeholder={'Marvel\nDark Horse Comics'}>{(settings.publishers ?? []).join('\n')}</textarea>
						<span class="small muted">“Marvel” also matches “Marvel Comics”. The start year skips older runs, e.g. 2015 keeps Marvel’s modern Star Wars but drops the 1977 series.</span>
					</div>
				</fieldset>
			{/if}
			{#if source === 'metron' || source === 'hardcover'}
				<div class="field">
					<label for="follow">Watch for new releases in (one per line)</label>
					<textarea class="input" id="follow" name="follow" rows="3">{(settings.follow ?? []).join('\n')}</textarea>
					<span class="small muted">
						{source === 'metron'
							? 'Series names as Metron writes them. “Star Wars” matches every series with Star Wars in its name.'
							: 'Series names exactly as Hardcover writes them, e.g. “Star Wars”.'}
					</span>
				</div>
			{/if}
			<div><button class="btn primary">Save</button></div>
		</form>
	</section>

	{#if c.style === 'log'}
		<section class="card stack">
			<h2>Regal Unlimited</h2>
			<p class="muted small">
				What the plan costs and what a ticket would cost without it. Add a new row with its start date when a price changes, so
				past savings stay correct.
			</p>
			{#if form?.priceError}<p class="error" role="alert">{form.priceError}</p>{/if}
			{#if form?.pricesSaved}<p class="notice" role="status">Prices saved.</p>{/if}
			<form method="POST" action="?/prices" class="stack">
				{#each prices as p, i (i)}
					<div class="row">
						<div class="field"><label for={`from-${i}`}>From</label><input class="input" id={`from-${i}`} name="from" type="date" bind:value={p.from} /></div>
						<div class="field"><label for={`fee-${i}`}>Monthly fee ($)</label><input class="input" id={`fee-${i}`} name="monthlyFee" type="number" step="0.01" min="0" bind:value={p.monthlyFee} /></div>
						<div class="field"><label for={`ticket-${i}`}>Ticket price ($)</label><input class="input" id={`ticket-${i}`} name="ticketPrice" type="number" step="0.01" min="0" bind:value={p.ticketPrice} /></div>
						<button type="button" class="btn small danger" style="align-self: flex-end" onclick={() => prices.splice(i, 1)}>Remove</button>
					</div>
				{/each}
				<div class="row">
					<button type="button" class="btn" onclick={() => prices.push({ from: new Date().toISOString().slice(0, 10), monthlyFee: 25, ticketPrice: 17 })}>+ Add a price</button>
					<button class="btn primary">Save prices</button>
				</div>
			</form>
		</section>
	{/if}

	<section class="card stack">
		<h2>Delete this collection</h2>
		<p class="muted small">Removes the collection and every item in it. Your nightly backups still have a copy.</p>
		{#if form?.deleteError}<p class="error" role="alert">{form.deleteError}</p>{/if}
		<form method="POST" action="?/delete" class="row">
			<label class="sr-only" for="confirm">Type the collection's name to confirm</label>
			<input class="input" id="confirm" name="confirm" placeholder={`Type “${c.name}”`} style="max-width: 280px" />
			<button class="btn danger">Delete collection</button>
		</form>
	</section>
</div>
