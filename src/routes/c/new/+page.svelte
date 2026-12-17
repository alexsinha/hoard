<script lang="ts">
	import CollectionForm from '$lib/components/CollectionForm.svelte';
	import { STYLE_INFO } from '$lib/types';
	let { data, form } = $props();
</script>

<svelte:head><title>New collection · Hoard</title></svelte:head>

<div class="stack" style="max-width: 900px">
	<h1>New collection</h1>

	<section class="stack">
		<h2>Start from one of yours</h2>
		<div class="grid-tiles">
			{#each data.templates as t (t.id)}
				<form method="POST" action="?/template" class="card tpl">
					<input type="hidden" name="id" value={t.id} />
					<span class="eyebrow" style:color={t.color}>{STYLE_INFO[t.style].label}</span>
					<strong class="tname">{t.name}</strong>
					<span class="small muted">{t.fields.map((f) => f.label).join(', ')}</span>
					<button class="btn small" disabled={t.exists}>{t.exists ? 'Already added' : 'Add'}</button>
				</form>
			{/each}
		</div>
	</section>

	<section class="stack">
		<h2>Or build your own</h2>
		<CollectionForm
			initial={{ name: '', style: 'checklist', color: '#8B7BFF', fields: [{ label: 'Name', type: 'text' }] }}
			submitLabel="Create collection"
			error={form?.error}
		/>
	</section>
</div>

<style>
	.tpl {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 16px;
	}
	.tname {
		font-family: var(--display);
		font-size: 18px;
	}
	.tpl .btn {
		margin-top: auto;
		align-self: flex-start;
	}
</style>
