<script lang="ts">
	let { data, form } = $props();
	const when = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
	const device = (ua: string | null) => {
		if (!ua) return 'Unknown device';
		const os = /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Device';
		const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'browser';
		return `${br} on ${os}`;
	};
	const sources = [
		{ key: 'tmdb_token', name: 'TMDB', help: 'movies; the API Read Access Token', url: 'https://www.themoviedb.org/settings/api' },
		{ key: 'metron_token', name: 'Metron', help: 'comics and releases; enter username:password, or a token', url: 'https://metron.cloud/' },
		{ key: 'hardcover_token', name: 'Hardcover', help: 'novels and book releases; the token from Settings > API', url: 'https://hardcover.app/account/api' }
	] as const;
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
			<h2>Trusted devices</h2>
			{#if data.trusted.length}<form method="POST" action="?/forgetAll"><button class="btn small">Forget all</button></form>{/if}
		</div>
		<p class="muted small">These skip the two-factor code for 30 days from when you trusted them; your password is still needed. Tick “Trust this device” when you enter a code to add one. Changing your password forgets them all.</p>
		{#if data.trusted.length}
			<div class="scroll-x">
				<table class="data">
					<thead><tr><th>Device</th><th>Trusted until</th><th>Last used</th><th><span class="sr-only">Action</span></th></tr></thead>
					<tbody>
						{#each data.trusted as d (d.id_hash)}
							<tr>
								<td>{device(d.label)}{#if d.current} <span class="badge have">This device</span>{/if}</td>
								<td>{when(d.expires_at)}</td>
								<td>{when(d.last_used)}</td>
								<td style="text-align: right"><form method="POST" action="?/forget"><input type="hidden" name="id" value={d.id_hash} /><button class="btn small">Forget</button></form></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="small muted">No trusted devices.</p>
		{/if}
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

	<section class="card stack" id="keys">
		<h2>Lookup keys</h2>
		<p class="muted small">These let Hoard look up movies, comics and books and check for new releases. Keys stay on your server and are never shown in full again.</p>
		{#if form?.keyError}<p class="error" role="alert">{form.keyError}</p>{/if}
		{#if form?.keyOk}<p class="notice">{form.keyOk}</p>{/if}
		{#each sources as s (s.key)}
			<form method="POST" action="?/keys" class="keyrow">
				<input type="hidden" name="key" value={s.key} />
				<div class="field grow">
					<label for={s.key}>{s.name} <span class="muted small">· {s.help} (<a href={s.url} target="_blank" rel="noreferrer noopener">get one</a>)</span></label>
					<input class="input" id={s.key} name="value" type="password" autocomplete="off" spellcheck="false" placeholder={data.keys[s.key] ?? 'Not set'} />
				</div>
				<button class="btn small primary">Save</button>
				{#if data.keys[s.key]}<button class="btn small" name="clear" value="1" formnovalidate>Remove</button>{/if}
			</form>
		{/each}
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

<style>
	.keyrow { display: flex; gap: 8px; align-items: flex-end; flex-wrap: wrap; }
	.grow { flex: 1 1 260px; }
</style>
