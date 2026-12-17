<script lang="ts">
	import { STATUS_LABELS, type Status } from '$lib/types';
	let { data, form } = $props();
	const c = $derived(data.collection);

	type Sheet = { name: string; headers: string[]; rowCount: number; sample: string[][] };
	type T = { kind: string; key?: string };
	const enc = (t: T | undefined) => (!t ? 'ignore' : t.kind === 'field' ? `field:${t.key}` : t.kind);

	// Wizard state, refilled from whichever step the server just answered.
	let sheetsPicked = $state<string[]>([]);
	let cols = $state<string[]>([]);
	let mode = $state<'add' | 'update'>('add');
	let matchKey = $state('');
	let defaultStatus = $state('');

	$effect(() => {
		if (!form || !('step' in form)) return;
		if (form.step === 'map') {
			const first = (form.sheets as Sheet[])[0];
			sheetsPicked = (form.sheets as Sheet[]).filter((s) => s.headers.join('|') === first.headers.join('|')).map((s) => s.name);
			cols = (form.headers as string[]).map((h) => enc((form.guess as Record<string, T>)[h]));
			mode = 'add';
			matchKey = data.fields[0]?.key ?? '';
			defaultStatus = '';
		} else if (form.step === 'preview') {
			const plan = form.plan as { sheets: string[]; columns: Record<string, T>; mode: 'add' | 'update'; matchKey?: string; defaultStatus?: string };
			sheetsPicked = plan.sheets;
			cols = (form.headers as string[]).map((h) => enc(plan.columns[h]));
			mode = plan.mode;
			matchKey = plan.matchKey ?? '';
			defaultStatus = plan.defaultStatus ?? '';
		}
	});

	const mapping = $derived(form && 'step' in form && (form.step === 'map' || form.step === 'preview') ? form : null);
</script>

<svelte:head><title>Import into {c.name} · Hoard</title></svelte:head>

<div class="stack" style="max-width: 1000px">
	<p class="small"><a href={`/c/${c.slug}`}>← {c.name}</a></p>
	<h1>Import a spreadsheet</h1>
	{#if form && 'error' in form && form.error}<p class="error" role="alert">{form.error}</p>{/if}

	{#if form && 'step' in form && form.step === 'done'}
		<div class="card stack">
			<h2>Imported</h2>
			<p>{form.added} added{form.updated ? `, ${form.updated} existing items updated` : ''}.</p>
			<div class="row">
				<a class="btn primary" href={`/c/${c.slug}`}>See {c.name}</a>
				<a class="btn" href={`/c/${c.slug}/import`}>Import another file</a>
				{#if form.added}
					<form method="POST" action="?/undo"><input type="hidden" name="batch" value={form.batch} /><button class="btn danger">Undo: remove the {form.added} added</button></form>
				{/if}
			</div>
			{#if form.updated}<p class="small muted">Undo removes added items only; updated items keep their new values.</p>{/if}
		</div>
	{:else if form && 'step' in form && form.step === 'undone'}
		<div class="card stack">
			<p>Removed {form.removed} items from that import.</p>
			<div class="row"><a class="btn" href={`/c/${c.slug}`}>Back to {c.name}</a></div>
		</div>
	{:else if mapping}
		<form method="POST" class="stack">
			<input type="hidden" name="token" value={mapping.token} />
			<input type="hidden" name="fileName" value={mapping.fileName} />

			<section class="card stack">
				<h2>1. Sheets from {mapping.fileName}</h2>
				<p class="small muted">Sheets with the same columns (like one tab per year) can be combined.</p>
				<div class="row">
					{#each mapping.sheets as s (s.name)}
						<label class="pill"><input type="checkbox" name="sheet" value={s.name} bind:group={sheetsPicked} /> {s.name} · {s.rowCount} rows</label>
					{/each}
				</div>
			</section>

			<section class="card stack">
				<h2>2. Where each column goes</h2>
				<div class="scroll-x">
					<table class="data">
						<thead><tr><th>Column in your file</th><th>Example</th><th>Goes into</th></tr></thead>
						<tbody>
							{#each mapping.headers as h, i (h)}
								{@const sheet = (mapping.sheets as Sheet[]).find((s) => s.headers.includes(h))}
								<tr>
									<td>{h}</td>
									<td class="muted small">{sheet ? sheet.sample.map((r) => r[sheet.headers.indexOf(h)]).filter(Boolean).slice(0, 2).join(' · ') : ''}</td>
									<td>
										<label class="sr-only" for={`col_${i}`}>Target for {h}</label>
										<select class="input" id={`col_${i}`} name={`col_${i}`} bind:value={cols[i]}>
											<option value="ignore">Skip this column</option>
											{#each data.fields as f (f.key)}<option value={`field:${f.key}`}>{f.label}</option>{/each}
											{#if c.style !== 'log'}
												<option value="status">Have it? (filled in = have, blank = missing)</option>
												<option value="quantity">Quantity</option>
											{/if}
											<option value="notes">Notes</option>
										</select>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<section class="card stack">
				<h2>3. New items or updates</h2>
				<label class="row"><input type="radio" name="mode" value="add" bind:group={mode} /> Add every row as a new item</label>
				<label class="row">
					<input type="radio" name="mode" value="update" bind:group={mode} /> Update items that match on
					<select class="input" name="matchKey" bind:value={matchKey} style="width: auto" aria-label="Field to match on">
						{#each data.fields as f (f.key)}<option value={f.key}>{f.label}</option>{/each}
					</select>
					and add the rest
				</label>
				{#if c.style !== 'log'}
					<div class="field" style="max-width: 360px">
						<label for="defaultStatus">Status for rows without a "have it?" column</label>
						<select class="input" id="defaultStatus" name="defaultStatus" bind:value={defaultStatus}>
							<option value="">Have (default)</option>
							{#each ['have', 'want', 'missing'] as s (s)}<option value={s}>{STATUS_LABELS[s as Status]}</option>{/each}
						</select>
					</div>
				{/if}
			</section>

			{#if mapping.step === 'preview'}
				<section class="card stack">
					<h2>4. Check before importing</h2>
					<p>
						{mapping.total} rows ready{mapping.matched ? `: ${mapping.matched} update existing items, ${mapping.total - mapping.matched} are new` : ''}.
						{#if mapping.problemCount}{mapping.problemCount} rows have a value that didn't fit; it's kept in that item's notes.{/if}
					</p>
					<div class="scroll-x">
						<table class="data">
							<thead><tr>{#each data.fields as f (f.key)}<th>{f.label}</th>{/each}{#if c.style !== 'log'}<th>Status</th><th>Qty</th>{/if}</tr></thead>
							<tbody>
								{#each mapping.sample as r, i (i)}
									<tr>
										{#each r.cells as cell, j (j)}<td>{cell}</td>{/each}
										{#if c.style !== 'log'}<td>{r.status ? STATUS_LABELS[r.status as Status] : ''}{r.matched ? ' (update)' : ''}</td><td>{r.quantity}</td>{/if}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					{#if mapping.problems.length}
						<details>
							<summary>Rows with problems ({mapping.problemCount})</summary>
							<ul class="small">
								{#each mapping.problems as p (p.sheet + p.row)}<li>{p.sheet}, row {p.row}: {p.problems.join('; ')}</li>{/each}
							</ul>
						</details>
					{/if}
				</section>
			{/if}

			<div class="row">
				<button class="btn" formaction="?/preview">{mapping.step === 'preview' ? 'Refresh preview' : 'Preview'}</button>
				{#if mapping.step === 'preview'}<button class="btn primary" formaction="?/commit">Import {mapping.total} rows</button>{/if}
			</div>
		</form>
	{:else}
		<form method="POST" action="?/upload" enctype="multipart/form-data" class="card stack" style="max-width: 640px">
			<p class="muted">Upload an Excel (.xlsx) or CSV file. You'll choose where each column goes and see a preview before anything is saved.</p>
			<div class="field"><label for="file">Spreadsheet</label><input id="file" name="file" type="file" accept=".xlsx,.csv" required /></div>
			<div><button class="btn primary">Upload</button></div>
		</form>
		<section class="card stack small" style="max-width: 640px">
			<h2>Tips for your files</h2>
			<ul>
				<li><strong>Regal Unlimited:</strong> import into Theater visits and tick every year tab; they're combined into one log.</li>
				<li><strong>Hard Rock Pins:</strong> first import the <em>Master Location List</em> tab (its "Have?" column sets have or missing). Then import the <em>Tracker</em> tab with "Update items that match on City", mapping Place to City and Quantity to Quantity.</li>
				<li><strong>Swarovski snowflakes:</strong> map "year" to Year and "Have" to "Have it?".</li>
			</ul>
		</section>
	{/if}
</div>

<style>
	label.row {
		color: var(--text);
		gap: 8px;
	}
	input[type='checkbox'],
	input[type='radio'] {
		width: 18px;
		height: 18px;
		accent-color: var(--accent);
	}
	.pill {
		gap: 8px;
	}
</style>
