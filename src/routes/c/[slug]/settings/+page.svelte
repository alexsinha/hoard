<script lang="ts">
	import CollectionForm from '$lib/components/CollectionForm.svelte';
	import { page } from '$app/state';
	let { data, form } = $props();
	const c = $derived(data.collection);
	type Price = { from: string; monthlyFee: number; ticketPrice: number };
	const regal = $derived((c.settings as { regal?: { prices: Price[] } }).regal);
	// svelte-ignore state_referenced_locally
	let prices = $state<Price[]>(regal ? [...regal.prices] : []);
</script>

<svelte:head><title>{c.name} settings · Hoard</title></svelte:head>

<div class="stack" style="max-width: 900px">
	<p class="small"><a href={`/c/${c.slug}`}>← {c.name}</a></p>
	<h1>Collection settings</h1>
	{#if page.url.searchParams.get('saved')}<p class="notice" role="status">Saved.</p>{/if}

	{#key c.id}
		<CollectionForm
			initial={{ name: c.name, style: c.style, color: c.color, fields: data.fields }}
			submitLabel="Save settings"
			error={form?.error}
		/>
	{/key}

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
