<script lang="ts">
	import { STATUSES, STATUS_LABELS, type Collection, type Field, type Item } from '$lib/types';
	let {
		collection,
		fields,
		item,
		error,
		submitLabel,
		prefill,
		lookup = null,
		defaultStatus
	}: {
		collection: Collection;
		fields: Field[];
		item?: Item | null;
		error?: string;
		submitLabel: string;
		prefill?: Record<string, unknown>;
		lookup?: { source: string; sourceId: string; coverUrl: string | null; releaseId: number | null } | null;
		defaultStatus?: string;
	} = $props();

	const val = (k: string) => {
		const v = item ? item.data[k] : prefill?.[k];
		if (v === undefined || v === null) return '';
		return Array.isArray(v) ? v.join(', ') : String(v);
	};
</script>

<form method="POST" action="?/save" class="stack" enctype="multipart/form-data">
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<div class="cols">
		{#each fields as f (f.key)}
			<div class="field" class:wide={f.type === 'longtext'}>
				{#if f.type === 'boolean'}
					<label class="check"><input type="checkbox" name={`f_${f.key}`} checked={!!(item ? item.data[f.key] : prefill?.[f.key])} /> {f.label}</label>
				{:else}
					<label for={`f_${f.key}`}>{f.label}{f.type === 'rating' ? ' (0–10)' : ''}{f.type === 'tags' ? ' (separate with commas)' : ''}</label>
					{#if f.type === 'longtext'}
						<textarea class="input" id={`f_${f.key}`} name={`f_${f.key}`}>{val(f.key)}</textarea>
					{:else if f.type === 'select'}
						<select class="input" id={`f_${f.key}`} name={`f_${f.key}`}>
							<option value="">—</option>
							{#each f.options as o (o)}<option value={o} selected={val(f.key) === o}>{o}</option>{/each}
						</select>
					{:else}
						<input
							class="input"
							id={`f_${f.key}`}
							name={`f_${f.key}`}
							value={val(f.key)}
							type={f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : f.type === 'url' ? 'url' : f.type === 'number' || f.type === 'money' || f.type === 'rating' ? 'number' : 'text'}
							step={f.type === 'money' ? '0.01' : f.type === 'rating' ? '0.5' : 'any'}
							min={f.type === 'rating' ? 0 : undefined}
							max={f.type === 'rating' ? 10 : undefined}
							required={f.position === 0}
						/>
					{/if}
				{/if}
			</div>
		{/each}
	</div>

	{#if collection.style !== 'log'}
		<div class="row">
			<fieldset class="row">
				<legend class="sr-only">Status</legend>
				{#each STATUSES as s (s)}
					<label class="pill radio"><input type="radio" name="status" value={s} checked={(item?.status ?? defaultStatus ?? 'have') === s} /> {STATUS_LABELS[s]}</label>
				{/each}
			</fieldset>
			<div class="field" style="width: 140px">
				<label for="quantity">How many</label>
				<input class="input" id="quantity" name="quantity" type="number" min="0" step="1" value={item?.quantity ?? 1} />
			</div>
		</div>
	{/if}

	<div class="field">
		<label for="notes">Notes</label>
		<textarea class="input" id="notes" name="notes">{item?.notes ?? ''}</textarea>
	</div>
	{#if lookup}
		<input type="hidden" name="source" value={lookup.source} />
		<input type="hidden" name="source_id" value={lookup.sourceId} />
		{#if lookup.releaseId}<input type="hidden" name="release_id" value={lookup.releaseId} />{/if}
		{#if lookup.coverUrl}
			<input type="hidden" name="cover_url" value={lookup.coverUrl} />
			<label class="check cover"><input type="checkbox" name="use_cover" checked /> <img src={lookup.coverUrl} alt="" referrerpolicy="no-referrer" /> Save this cover as the photo</label>
		{/if}
	{/if}
	<div class="field">
		<label for="photo">Add a photo (JPEG, PNG, GIF or WebP, under 10 MB)</label>
		<input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/gif,image/webp" />
	</div>
	<div><button class="btn primary">{submitLabel}</button></div>
</form>

<style>
	.cover { display: flex; align-items: center; gap: 10px; }
	.cover img { width: 48px; height: 70px; object-fit: cover; border-radius: 4px; }
	.cols {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: 16px;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		margin-top: 22px;
		color: var(--text);
	}
	.check input,
	.radio input {
		width: 18px;
		height: 18px;
		accent-color: var(--accent);
	}
	.radio {
		gap: 6px;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
	}
</style>
