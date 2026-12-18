<script lang="ts">
	import ItemForm from '$lib/components/ItemForm.svelte';
	import { formatValue, itemTitle, STATUS_LABELS } from '$lib/types';
	import { afterNavigate } from '$app/navigation';
	let { data, form } = $props();
	// Came here from the collection? Then "back" returns to it as you left it: same groups open, same scroll.
	let cameFromList = $state(false);
	afterNavigate(({ from }) => {
		if (from?.url.pathname === `/c/${data.collection.slug}`) cameFromList = true;
	});
	const back = (e: MouseEvent) => {
		if (cameFromList && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
			e.preventDefault();
			history.back();
		}
	};
	const title = $derived(itemTitle(data.fields, data.item));
	// Every filled-in field except the one used as the title, shown read-only: short ones in a grid,
	// then the ones set to their own row, each in the collection's field order.
	const all = $derived(
		data.fields
			.slice(1)
			.filter((f) => f.detail !== 'hidden')
			.map((f) => ({ row: f.detail === 'row', label: f.label, value: f.type === 'boolean' ? (data.item.data[f.key] ? 'Yes' : '') : formatValue(f.type, data.item.data[f.key]), long: f.type === 'longtext', link: f.type === 'url' && /^https?:\/\//.test(String(data.item.data[f.key] ?? '')) ? String(data.item.data[f.key]) : null }))
			.filter((x) => x.value)
	);
	const facts = $derived([...all.filter((x) => !x.row), ...all.filter((x) => x.row)]);
</script>

<svelte:head><title>{title} · Hoard</title></svelte:head>

<div class="stack" style="max-width: 860px">
	<p class="small"><a href={`/c/${data.collection.slug}`} onclick={back}>← {data.collection.name}</a></p>
	{#if form?.saved}<p class="notice" role="status">Saved.</p>{/if}
	{#if data.photoError}<p class="error" role="alert">{data.photoError}</p>{/if}

	<section class="card hero">
		{#if data.photos.length}<img class="poster" src={`/photos/${data.photos[0].file}`} alt={`Poster for ${title}`} />{/if}
		<div class="stack" style="gap: 12px; min-width: 0">
			<h1 style="margin: 0">{title}</h1>
			{#if data.item.status}<div><span class={`badge ${data.item.status}`}>{STATUS_LABELS[data.item.status]}</span>{#if data.collection.style !== 'log' && data.item.quantity > 1} <span class="small muted">× {data.item.quantity}</span>{/if}</div>{/if}
			{#if facts.length}
				<dl class="facts">
					{#each facts as f (f.label)}<div class:long={f.long || f.row}><dt>{f.label}</dt><dd>{#if f.link}<a href={f.link} target="_blank" rel="noreferrer noopener">Open ↗</a>{:else}{f.value}{/if}</dd></div>{/each}
				</dl>
			{:else}
				<p class="muted small">Nothing else filled in yet.</p>
			{/if}
			{#if data.item.notes}<p class="small" style="white-space: pre-wrap">{data.item.notes}</p>{/if}
			{#if data.item.source === 'tmdb' && data.item.source_id}<p class="small"><a href={`https://www.themoviedb.org/movie/${data.item.source_id}`} target="_blank" rel="noreferrer noopener">See it on TMDB</a></p>{/if}
		</div>
	</section>

	<details class="card edit" open={!!form?.error}>
		<summary><h2 style="display: inline">Edit</h2></summary>
		<div class="stack" style="margin-top: 16px">
			{#if data.photos.length}
				<div class="photos">
					{#each data.photos as p (p.id)}
						<figure>
							<img src={`/photos/${p.file}`} alt={`Photo of ${title}`} />
							<form method="POST" action="?/deletePhoto"><input type="hidden" name="photo" value={p.id} /><button class="btn small danger">Remove photo</button></form>
						</figure>
					{/each}
				</div>
			{/if}
			{#key data.item.updated_at}
				<ItemForm collection={data.collection} fields={data.fields} item={data.item} error={form?.error} submitLabel="Save changes" />
			{/key}
		</div>
	</details>

	<form method="POST" action="?/delete" onsubmit={(e) => { if (!confirm(`Delete “${title}”? This can't be undone.`)) e.preventDefault(); }}>
		<button class="btn danger">Delete item</button>
	</form>
</div>

<style>
	.hero { display: flex; gap: 24px; align-items: flex-start; flex-wrap: wrap; }
	.poster { width: 220px; height: auto; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 12px; box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45); }
	.facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px 24px; margin: 0; }
	.facts .long { grid-column: 1 / -1; }
	.facts dt { font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
	.facts dd { margin: 2px 0 0; color: var(--text); white-space: pre-wrap; }
	.edit > summary { cursor: pointer; }
	.photos {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
	figure {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	figure img {
		width: 200px;
		height: 260px;
		object-fit: cover;
		border-radius: 10px;
	}
</style>
