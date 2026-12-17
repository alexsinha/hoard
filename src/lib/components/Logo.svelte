<script lang="ts">
	let { size = 28 }: { size?: number } = $props();
</script>

<!-- Hoard's treasure chest. The same drawing is in static/favicon.svg (with a background) for the browser tab and Docker. -->
<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
	<defs>
		<linearGradient id="hoard-lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A897FF" /><stop offset="1" stop-color="#7B68F0" /></linearGradient>
		<linearGradient id="hoard-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5E6BF2" /><stop offset="1" stop-color="#3D4BC9" /></linearGradient>
	</defs>
<g>
	<path d="M9 30v-7C9 13.5 18 8 32 8s23 5.5 23 15v7z" fill="url(#hoard-lid)" />
	<path d="M9 30h46v20a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" fill="url(#hoard-body)" />
	<path d="M9 30h46" stroke="#F5C86B" stroke-width="3" />
	<path d="M17 10.5V54M47 10.5V54" stroke="#F5C86B" stroke-width="3.5" opacity=".9" />
	<path d="M9 50a4 4 0 0 0 4 4h38a4 4 0 0 0 4-4" fill="none" stroke="#F5C86B" stroke-width="3" />
	<rect x="26" y="25" width="12" height="14" rx="3" fill="#F5C86B" />
	<circle cx="32" cy="30.5" r="2.2" fill="#1B1640" />
	<path d="M32 31.5v4" stroke="#1B1640" stroke-width="2" stroke-linecap="round" />
	<path d="M14 21c2-6 8-9.5 18-9.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".35" />
</g>
</svg>
