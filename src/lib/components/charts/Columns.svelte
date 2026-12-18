<script lang="ts">
	/** Vertical bars on one baseline; each bar names its value on hover and above the bar. */
	let { items, color, height = 150, unit = 'visits' }: { items: { label: string; value: number }[]; color: string; height?: number; unit?: string } = $props();
	const max = $derived(Math.max(1, ...items.map((i) => i.value)));
</script>

<div class="wrap"><div class="cols" class:many={items.length > 8} class:lots={items.length > 14} style:--h={`${height}px`} style:grid-template-columns={`repeat(${items.length}, minmax(0, 1fr))`}>
	{#each items as it (it.label)}
		<div class="col" title={`${it.label}: ${it.value} ${unit}`}>
			<span class="v">{it.value || ''}</span>
			<span class="b" style:height={`${(it.value / max) * height}px`} style:background={color}></span>
			<span class="l">{it.label}</span>
		</div>
	{/each}
</div></div>

<style>
	.wrap { container-type: inline-size; }
	/* On narrow screens, crowded charts name every second (or third) bar so the labels stay readable. */
	@container (max-width: 520px) {
		.many .col:nth-child(even) .l { visibility: hidden; }
		.lots .col .l { visibility: hidden; }
		.lots .col:nth-child(3n + 1) .l { visibility: visible; }
		.many .l { overflow: visible; text-overflow: clip; }
		.many .v { font-size: 10px; }
	}
	.cols { display: grid; gap: 4px; align-items: end; height: calc(var(--h) + 44px); border-bottom: 0; }
	.col { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 4px; height: 100%; min-width: 0; }
	.b { width: 100%; max-width: 34px; min-height: 0; border-radius: 4px 4px 0 0; }
	.v { font-size: 12px; color: var(--text-2); font-variant-numeric: tabular-nums; }
	.l { font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
</style>
