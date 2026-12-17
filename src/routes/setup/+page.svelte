<script lang="ts">
	import AuthCard from '$lib/components/AuthCard.svelte';
	let { form } = $props();
</script>

<svelte:head><title>Set up Hoard</title></svelte:head>

<AuthCard title="Create your account">
	<p class="muted small">This only happens once. The setup code is printed in the container log when Hoard starts.</p>
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<form method="POST" class="stack">
		<div class="field"><label for="code">Setup code</label><input class="input" id="code" name="code" autocomplete="off" required /></div>
		<div class="field"><label for="username">Username</label><input class="input" id="username" name="username" autocomplete="username" value={form?.username ?? ''} required /></div>
		<div class="field"><label for="password">Password (12 characters or more)</label><input class="input" id="password" name="password" type="password" autocomplete="new-password" minlength="12" required /></div>
		<div class="field"><label for="confirm">Password again</label><input class="input" id="confirm" name="confirm" type="password" autocomplete="new-password" required /></div>
		<button class="btn primary">Create account</button>
	</form>
</AuthCard>
