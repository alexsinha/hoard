<script lang="ts">
	let { size = 28 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
	<rect x="3" y="9" width="22" height="15" rx="3" fill="none" stroke="#8B7BFF" stroke-width="2" />
	<path d="M3 13h22M10 9V5h8v4" fill="none" stroke="#8B7BFF" stroke-width="2" />
</svg>
