<script lang="ts">
	import AuthCard from '$lib/components/AuthCard.svelte';
	let { form } = $props();
	let recovery = $state(false);
	$effect(() => {
		if (form?.recovery) recovery = true;
	});
</script>

<svelte:head><title>Two-factor code</title></svelte:head>

<AuthCard title={recovery ? 'Recovery code' : 'Two-factor code'}>
	<p class="muted">
		{recovery ? 'Enter one of the recovery codes you saved. Each works once.' : 'Enter the 6-digit code from your authenticator app.'}
	</p>
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<form method="POST" class="stack">
		<input type="hidden" name="mode" value={recovery ? 'recovery' : 'totp'} />
		<label class="sr-only" for="code">Code</label>
		{#if recovery}
			<input class="input code" id="code" name="code" autocomplete="off" required />
		{:else}
			<input class="input code" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]*" maxlength="7" required />
		{/if}
		<label class="check small"><input type="checkbox" name="remember" /> Trust this device for 30 days (you'll still need your password)</label>
		<button class="btn primary">Verify and sign in</button>
	</form>
	<button class="btn" type="button" onclick={() => (recovery = !recovery)}>
		{recovery ? 'Use my authenticator app' : 'Use a recovery code'}
	</button>
</AuthCard>

<style>
	.code {
		font-family: var(--display);
		font-size: 24px;
		letter-spacing: 6px;
		text-align: center;
	}
</style>
