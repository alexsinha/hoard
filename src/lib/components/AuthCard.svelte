<script lang="ts">
	import Logo from './Logo.svelte';
	import type { Snippet } from 'svelte';
	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<div class="wrap">
	<div class="card box stack">
		<div class="brand"><Logo size={32} /> <span>Hoard</span></div>
		<h1>{title}</h1>
		{@render children()}
	</div>
</div>

<style>
	.wrap {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 40px 16px;
	}
	.box {
		width: 100%;
		max-width: 420px;
		padding: 36px 32px;
		border-radius: 18px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		font-family: var(--display);
		font-weight: 700;
		font-size: 26px;
	}
	h1 {
		font-size: 24px;
	}
</style>
