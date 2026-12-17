<script lang="ts">
	import { iconFor } from '$lib/icons';
	let { icon, color, size = 18 }: { icon: string | null | undefined; color: string; size?: number } = $props();
	const i = $derived(iconFor(icon));
</script>

{#if i.d}
	<svg class="cicon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke={color} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={i.d} /></svg>
{:else}
	<span class="cdot" style:background={color} style:width={`${Math.round(size / 2)}px`} style:height={`${Math.round(size / 2)}px`} style:margin={`0 ${Math.round(size / 4)}px`}></span>
{/if}

<style>
	.cicon { flex: none; }
	.cdot { display: inline-block; border-radius: 50%; flex: none; }
</style>
