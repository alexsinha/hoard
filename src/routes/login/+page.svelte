<script lang="ts">
	import AuthCard from '$lib/components/AuthCard.svelte';
	let { form } = $props();
</script>

<svelte:head><title>Sign in to Hoard</title></svelte:head>

<AuthCard title="Sign in">
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<form method="POST" class="stack">
		<div class="field"><label for="username">Username</label><input class="input" id="username" name="username" autocomplete="username" value={form?.username ?? ''} required /></div>
		<div class="field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required /></div>
		<button class="btn primary">Continue</button>
	</form>
	<p class="small muted">After 5 wrong tries, sign-in pauses for 15 minutes. There is no public sign-up.</p>
</AuthCard>
