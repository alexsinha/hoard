<script lang="ts">
	import ItemForm from '$lib/components/ItemForm.svelte';
	let { data, form } = $props();
</script>

<svelte:head><title>Add to {data.collection.name} · Hoard</title></svelte:head>

<div class="stack" style="max-width: 860px">
	<p class="small"><a href={`/c/${data.collection.slug}`}>← {data.collection.name}</a></p>
	<h1>Add to {data.collection.name}</h1>
	<ItemForm collection={data.collection} fields={data.fields} error={form?.error} submitLabel="Save" />
</div>
