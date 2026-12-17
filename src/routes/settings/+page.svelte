<script lang="ts">
	let { data, form } = $props();
	const when = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
	const device = (ua: string | null) => {
		if (!ua) return 'Unknown device';
		const os = /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Device';
		const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'browser';
		return `${br} on ${os}`;
	};
</script>

<svelte:head><title>Settings · Hoard</title></svelte:head>

<div class="stack" style="max-width: 760px">
	<h1>Settings</h1>

	<section class="card stack">
		<h2>Password</h2>
		{#if form?.passwordError}<p class="error" role="alert">{form.passwordError}</p>{/if}
		{#if form?.passwordOk}<p class="notice">Password changed. Other devices were signed out.</p>{/if}
		<form method="POST" action="?/password" class="stack">
			<div class="field"><label for="current">Current password</label><input class="input" id="current" name="current" type="password" autocomplete="current-password" required /></div>
			<div class="field"><label for="next">New password (12 characters or more)</label><input class="input" id="next" name="next" type="password" autocomplete="new-password" minlength="12" required /></div>
			<div class="field"><label for="confirm">New password again</label><input class="input" id="confirm" name="confirm" type="password" autocomplete="new-password" required /></div>
			<div><button class="btn">Change password</button></div>
		</form>
	</section>

	<section class="card stack">
		<div class="spread"><h2>Two-factor</h2><span class="badge have">On</span></div>
		<p class="muted">{data.codesLeft} recovery codes left.</p>
		<div><a class="btn" href="/settings/two-factor">Manage recovery codes</a></div>
	</section>

	<section class="card stack">
		<div class="spread">
			<h2>Signed-in devices</h2>
			<form method="POST" action="?/revokeOthers"><button class="btn small">Sign out all others</button></form>
		</div>
		<div class="scroll-x">
			<table class="data">
				<thead><tr><th>Device</th><th>Last used</th><th>IP</th><th><span class="sr-only">Action</span></th></tr></thead>
				<tbody>
					{#each data.sessions as s (s.id_hash)}
						<tr>
							<td>{device(s.user_agent)}{#if s.current} <span class="badge have">This device</span>{/if}</td>
							<td>{when(s.last_seen)}</td>
							<td class="muted">{s.ip ?? ''}</td>
							<td style="text-align: right">
								{#if !s.current}
									<form method="POST" action="?/revoke"><input type="hidden" name="id" value={s.id_hash} /><button class="btn small">Sign out</button></form>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section class="card stack">
		<div class="spread">
			<h2>Backups</h2>
			<form method="POST" action="?/backup"><button class="btn small">Back up now</button></form>
		</div>
		{#if form?.backupOk}<p class="notice">Backup saved.</p>{/if}
		<p class="muted small">A copy of the database is saved every day to the <code>backups</code> folder in your appdata share. The newest 14 are kept.</p>
		{#if data.backups.length}
			<ul class="small">
				{#each data.backups as b (b.name)}<li>{b.name} <span class="muted">({Math.round(b.size / 1024)} KB)</span></li>{/each}
			</ul>
		{:else}
			<p class="small muted">No backups yet.</p>
		{/if}
	</section>
</div>
