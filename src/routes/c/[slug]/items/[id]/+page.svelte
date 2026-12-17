<script lang="ts">
	import ItemForm from '$lib/components/ItemForm.svelte';
	import { itemTitle } from '$lib/types';
	let { data, form } = $props();
	const title = $derived(itemTitle(data.fields, data.item));
</script>

<svelte:head><title>{title} · Hoard</title></svelte:head>

<div class="stack" style="max-width: 860px">
	<p class="small"><a href={`/c/${data.collection.slug}`}>← {data.collection.name}</a></p>
	<h1>{title}</h1>
	{#if form?.saved}<p class="notice" role="status">Saved.</p>{/if}
	{#if data.photoError}<p class="error" role="alert">{data.photoError}</p>{/if}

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

	<form method="POST" action="?/delete" onsubmit={(e) => { if (!confirm(`Delete “${title}”? This can't be undone.`)) e.preventDefault(); }}>
		<button class="btn danger">Delete item</button>
	</form>
</div>

<style>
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
	img {
		width: 200px;
		height: 260px;
		object-fit: cover;
		border-radius: 10px;
	}
</style>
