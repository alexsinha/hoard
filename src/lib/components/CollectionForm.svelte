<script lang="ts">
	import CollectionIcon from './CollectionIcon.svelte';
	import { COLLECTION_ICONS } from '$lib/icons';
	import { FIELD_TYPES, FIELD_TYPE_LABELS, PALETTE, STYLES, STYLE_INFO, type DetailPlace, type FieldType, type Style } from '$lib/types';

	interface FieldDraft {
		label: string;
		type: FieldType;
		options: string;
		inList: boolean;
		detail: DetailPlace;
		key?: string;
	}
	let {
		initial,
		submitLabel,
		error,
		action = '?/save'
	}: {
		initial: { name: string; style: Style; color: string; icon?: string; fields: { label: string; type: FieldType; options?: string[]; key?: string; inList?: boolean; detail?: DetailPlace }[] };
		submitLabel: string;
		error?: string;
		action?: string;
	} = $props();

	// The form starts from `initial` and is edited locally from then on.
	// svelte-ignore state_referenced_locally
	let name = $state(initial.name);
	// svelte-ignore state_referenced_locally
	let style = $state<Style>(initial.style);
	// svelte-ignore state_referenced_locally
	let color = $state(initial.color);
	// svelte-ignore state_referenced_locally
	let icon = $state(initial.icon ?? 'dot');
	// svelte-ignore state_referenced_locally
	let fields = $state<FieldDraft[]>(initial.fields.map((f) => ({ label: f.label, type: f.type, options: (f.options ?? []).join(', '), key: f.key, inList: f.inList !== false, detail: f.detail ?? (f.type === 'longtext' ? 'row' : 'grid') })));

	const payload = $derived(
		JSON.stringify({
			name,
			style,
			color,
			icon,
			fields: fields.map((f) => ({
				label: f.label,
				type: f.type,
				key: f.key,
				inList: f.inList,
				detail: f.detail,
				options: f.type === 'select' ? f.options.split(',').map((o) => o.trim()).filter(Boolean) : []
			}))
		})
	);

	const add = () => fields.push({ label: '', type: 'text', options: '', inList: true, detail: 'grid' });
	const remove = (i: number) => fields.splice(i, 1);
	const move = (i: number, d: number) => {
		const j = i + d;
		if (j < 0 || j >= fields.length) return;
		[fields[i], fields[j]] = [fields[j], fields[i]];
	};
</script>

<form method="POST" {action} class="stack">
	<input type="hidden" name="payload" value={payload} />
	{#if error}<p class="error" role="alert">{error}</p>{/if}

	<div class="field">
		<label for="name">Name</label>
		<input class="input" id="name" bind:value={name} required maxlength="80" />
	</div>

	<fieldset class="stack">
		<legend class="small" style="color: var(--text-2); margin-bottom: 8px">Style</legend>
		<div class="styles">
			{#each STYLES as s (s)}
				<label class="style" class:on={style === s}>
					<input type="radio" name="style-pick" value={s} bind:group={style} class="sr-only" />
					<strong>{STYLE_INFO[s].label}</strong>
					<span class="small muted">{STYLE_INFO[s].desc}</span>
				</label>
			{/each}
		</div>
	</fieldset>

	<fieldset>
		<legend class="small" style="color: var(--text-2); margin-bottom: 8px">Icon in the side menu</legend>
		<div class="icons">
			{#each Object.entries(COLLECTION_ICONS) as [k, v] (k)}
				<label class="ipick" class:on={icon === k} title={v.label}>
					<input type="radio" name="icon-pick" value={k} bind:group={icon} class="sr-only" />
					<CollectionIcon icon={k} {color} size={22} />
					<span class="sr-only">{v.label}</span>
				</label>
			{/each}
		</div>
	</fieldset>

	<fieldset>
		<legend class="small" style="color: var(--text-2); margin-bottom: 8px">Colour</legend>
		<div class="row">
			{#each PALETTE as p (p)}
				<label class="swatch" class:on={color === p} style:background={p}>
					<input type="radio" name="color-pick" value={p} bind:group={color} class="sr-only" />
					<span class="sr-only">{p}</span>
				</label>
			{/each}
		</div>
	</fieldset>

	<section class="card stack">
		<div>
			<h2>Fields</h2>
			<p class="small muted">The first field is the item's name. Status, quantity, photos and notes come free on every item.</p>
		</div>
		{#each fields as f, i (i)}
			<div class="frow">
				<div class="field grow">
					<label for={`f-label-${i}`}>Field name</label>
					<input class="input" id={`f-label-${i}`} bind:value={f.label} required />
				</div>
				<div class="field">
					<label for={`f-type-${i}`}>Type</label>
					<select class="input" id={`f-type-${i}`} bind:value={f.type}>
						{#each FIELD_TYPES as t (t)}<option value={t}>{FIELD_TYPE_LABELS[t]}</option>{/each}
					</select>
				</div>
				{#if f.type === 'select'}
					<div class="field grow">
						<label for={`f-opt-${i}`}>Choices, separated by commas</label>
						<input class="input" id={`f-opt-${i}`} bind:value={f.options} />
					</div>
				{/if}
				<label class="check small inlist" title="Every field always shows when you open an item">
					<input type="checkbox" bind:checked={f.inList} disabled={i === 0} /> Show in table
				</label>
				{#if i > 0}
					<div class="field">
						<label for={`f-detail-${i}`}>On the item page</label>
						<select class="input" id={`f-detail-${i}`} bind:value={f.detail}>
							<option value="grid">With the details</option>
							<option value="row">Own row, below</option>
							<option value="hidden">Hidden</option>
						</select>
					</div>
				{/if}
				<div class="row tools">
					<button type="button" class="btn small" onclick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${f.label || 'field'} up`}>↑</button>
					<button type="button" class="btn small" onclick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label={`Move ${f.label || 'field'} down`}>↓</button>
					<button type="button" class="btn small danger" onclick={() => remove(i)} aria-label={`Remove ${f.label || 'field'}`}>Remove</button>
				</div>
			</div>
		{/each}
		<div><button type="button" class="btn" onclick={add}>+ Add field</button></div>
	</section>

	<div><button class="btn primary">{submitLabel}</button></div>
</form>

<style>
	.icons { display: flex; flex-wrap: wrap; gap: 6px; }
	.ipick { width: 42px; height: 42px; display: grid; place-items: center; border: 1px solid var(--border); border-radius: 10px; cursor: pointer; background: var(--surface); }
	.ipick:hover { border-color: var(--border-strong); }
	.ipick.on { border-color: var(--accent); background: var(--accent-soft); }
	.ipick:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
	}
	.styles {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.style {
		flex: 1 1 180px;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 14px;
		border-radius: 12px;
		border: 2px solid var(--border);
		background: var(--surface);
		cursor: pointer;
		color: var(--text);
	}
	.style.on {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.style:focus-within,
	.swatch:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.swatch {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		cursor: pointer;
		border: 3px solid transparent;
	}
	.swatch.on {
		border-color: var(--text);
	}
	.frow {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		align-items: flex-end;
		padding-top: 14px;
		border-top: 1px solid var(--border);
	}
	.grow {
		flex: 1 1 200px;
	}
	.tools {
		gap: 6px;
	}
</style>
