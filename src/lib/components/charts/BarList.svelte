<script lang="ts">
	/** Ranked horizontal bars: label, bar, count and an optional note (such as an average rating). */
	let { items, color, unit = 'visits', empty = 'Nothing to show yet.' }: { items: { label: string; value: number; note?: string }[]; color: string; unit?: string; empty?: string } = $props();
	const max = $derived(Math.max(1, ...items.map((i) => i.value)));
</script>

{#if items.length}
	<ol class="bl">
		{#each items as it (it.label)}
			<li title={`${it.label}: ${it.value} ${unit}${it.note ? `, ${it.note}` : ''}`}>
				<span class="name">{it.label}</span>
				<span class="track"><span class="fill" style:width={`${(it.value / max) * 100}%`} style:background={color}></span></span>
				<span class="n">{it.value}</span>
				<span class="note">{it.note ?? ''}</span>
			</li>
		{/each}
	</ol>
{:else}
	<p class="small muted">{empty}</p>
{/if}

<style>
	.bl { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
	li { display: grid; grid-template-columns: minmax(0, 11rem) 1fr 2.5rem 4.5rem; align-items: center; gap: 10px; font-size: 13px; }
	.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text); }
	.track { height: 10px; border-radius: 0 4px 4px 0; background: transparent; }
	.fill { display: block; height: 100%; border-radius: 0 4px 4px 0; min-width: 2px; }
	.n { text-align: right; font-variant-numeric: tabular-nums; color: var(--text); }
	.note { color: var(--muted); font-size: 12px; white-space: nowrap; }
</style>
