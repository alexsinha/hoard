<script lang="ts">
	/** Pick which years a chart covers. Nothing picked means every year. */
	let { years, selected = $bindable([]), label }: { years: string[]; selected?: string[]; label: string } = $props();
	const toggle = (y: string) => (selected = selected.includes(y) ? selected.filter((x) => x !== y) : [...selected, y].sort());
</script>

<div class="chips" role="group" aria-label={`Years shown in ${label}`}>
	<button type="button" class="chip" class:on={selected.length === 0} aria-pressed={selected.length === 0} onclick={() => (selected = [])}>All years</button>
	{#each years as y (y)}
		<button type="button" class="chip" class:on={selected.includes(y)} aria-pressed={selected.includes(y)} onclick={() => toggle(y)}>{y}</button>
	{/each}
</div>

<style>
	.chips { display: flex; flex-wrap: wrap; gap: 4px; }
	.chip { font: inherit; font-size: 12px; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--border); background: transparent; color: var(--text-2); cursor: pointer; min-height: 26px; }
	.chip:hover { border-color: var(--border-strong); color: var(--text); }
	.chip.on { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-text); }
</style>
