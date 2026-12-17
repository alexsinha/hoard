<script lang="ts">
	import AuthCard from '$lib/components/AuthCard.svelte';
	let { data, form } = $props();
</script>

<svelte:head><title>Two-factor sign-in</title></svelte:head>

{#snippet body()}
	{#if form?.codes}
		<p class="notice">Two-factor is on. Save these recovery codes somewhere safe, such as a password manager. Each one works once if you lose your phone. They won't be shown again.</p>
		<ul class="codes">
			{#each form.codes as c (c)}<li>{c}</li>{/each}
		</ul>
		<a class="btn primary" href="/">Continue to Hoard</a>
	{:else if data.enabled}
		<p>Two-factor is on. You have {data.codesLeft} recovery codes left.</p>
		<form method="POST" action="?/regenerate">
			<button class="btn">Make new recovery codes</button>
		</form>
		<p class="small muted">Making new codes cancels the old ones.</p>
	{:else}
		<p class="muted">Hoard needs a second step at sign-in. Scan this with an authenticator app (1Password, Google Authenticator, Authy, Bitwarden), then type the 6-digit code it shows.</p>
		{#if data.qr}<img class="qr" src={data.qr} alt="QR code for your authenticator app" width="220" height="220" />{/if}
		<details>
			<summary class="small">Can't scan? Type this key instead</summary>
			<code class="secret">{data.secret}</code>
		</details>
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<form method="POST" action="?/confirm" class="stack">
			<div class="field"><label for="code">Code from the app</label><input class="input" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" required /></div>
			<button class="btn primary">Turn on two-factor</button>
		</form>
	{/if}
{/snippet}

<AuthCard title="Two-factor sign-in">{@render body()}</AuthCard>

<style>
	.qr {
		align-self: center;
		border-radius: 12px;
		background: #fff;
	}
	.secret {
		display: block;
		margin-top: 8px;
		word-break: break-all;
		font-size: 14px;
		color: var(--accent-text);
	}
	.codes {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
		padding: 0;
		list-style: none;
		font-family: ui-monospace, monospace;
		font-size: 16px;
	}
</style>
