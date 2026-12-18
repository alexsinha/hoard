<script lang="ts">
	import { enhance } from '$app/forms';
	import CollectionIcon from '$lib/components/CollectionIcon.svelte';
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import Logo from '$lib/components/Logo.svelte';
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';

	let { data, children } = $props();
	// svelte-ignore state_referenced_locally
	let collapsed = $state(data.navCollapsed);
	const active = (href: string) => (href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href));
	// Phones and folded foldables (under 600px) get a top bar and a slide-out menu; unfolded foldables and
	// tablets (600-1024px) get the icon rail, which slides open over the page. Wider screens keep the
	// sidebar, collapsible as before.
	let drawer = $state(false);
	afterNavigate(() => (drawer = false));
	const small = () => matchMedia('(max-width: 1024px)').matches;
	function toggle() {
		if (small()) {
			drawer = !drawer;
			return;
		}
		collapsed = !collapsed;
		document.cookie = `hoard_nav=${collapsed ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax`;
	}
	let reordering = $state(false);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Hoard</title>
</svelte:head>

{#snippet icon(d: string)}
	<svg class="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path {d} /></svg>
{/snippet}

{#if data.user}
	<div class="shell" class:collapsed class:drawer>
		<header class="mbar">
			<button class="collapse" onclick={() => (drawer = true)} aria-label="Open menu" aria-expanded={drawer}>{@render icon('M4 7h16M4 12h16M4 17h16')}</button>
			<a class="brand" href="/" title="Hoard home"><Logo /> <span>Hoard</span></a>
			<a class="collapse" href="/releases" aria-label={`New releases${data.newReleases ? ` (${data.newReleases})` : ''}`}>
				{@render icon('M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0')}{#if data.newReleases}<span class="dot-count">{data.newReleases}</span>{/if}
			</a>
		</header>
		{#if drawer}<button class="scrim" aria-label="Close menu" onclick={() => (drawer = false)}></button>{/if}
		<nav aria-label="Main">
			<div class="top">
				<a class="brand" href="/" title="Hoard home"><Logo /> <span class="label">Hoard</span></a>
				<button class="collapse wide-only" onclick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} title={collapsed ? 'Expand menu' : 'Collapse menu'}>
					{@render icon(collapsed ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6')}
				</button>
				<button class="collapse rail-only" onclick={toggle} aria-expanded={drawer} aria-label={drawer ? 'Close menu' : 'Open menu'} title={drawer ? 'Close menu' : 'Open menu'}>
					{@render icon(drawer ? 'M6 6l12 12M18 6L6 18' : 'M9 6l6 6-6 6')}
				</button>
			</div>
			<a class="nav" class:on={active('/')} href="/" title="Home">{@render icon('M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z')}<span class="label">Home</span></a>
			<a class="nav" class:on={active('/releases')} href="/releases" title="New releases">{@render icon('M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0')}<span class="label">New releases</span>{#if data.newReleases}<span class="count label">{data.newReleases}</span>{/if}</a>
			<div class="group label grouphead">
				<p class="eyebrow muted">Collections</p>
				{#if data.collections.length > 1}
					<button class="reorder" onclick={() => (reordering = !reordering)} aria-pressed={reordering}>{reordering ? 'Done' : 'Reorder'}</button>
				{/if}
			</div>
			{#each data.collections as c, i (c.slug)}
				{#if reordering && (!collapsed || drawer)}
					<div class="nav moving">
						<span class="cic"><CollectionIcon icon={c.icon} color={c.color} size={18} /></span><span class="label">{c.name}</span>
						<form method="POST" action="/collections/order?/move" use:enhance class="arrows">
							<input type="hidden" name="slug" value={c.slug} />
							<button name="dir" value="-1" disabled={i === 0} aria-label={`Move ${c.name} up`}>↑</button>
							<button name="dir" value="1" disabled={i === data.collections.length - 1} aria-label={`Move ${c.name} down`}>↓</button>
						</form>
					</div>
				{:else}
					<a class="nav" class:on={active(`/c/${c.slug}`)} href={`/c/${c.slug}`} title={c.name}>
						<span class="cic"><CollectionIcon icon={c.icon} color={c.color} size={18} /></span><span class="label">{c.name}</span>
					</a>
				{/if}
			{/each}
			<a class="nav" class:on={active('/c/new')} href="/c/new" title="New collection">{@render icon('M12 5v14M5 12h14')}<span class="label">New collection</span></a>
			<div class="foot">
				<a class="nav" class:on={active('/settings')} href="/settings" title="Settings">{@render icon('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z')}<span class="label">Settings</span></a>
				<form method="POST" action="/logout"><button class="nav linkish" title="Sign out">{@render icon('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9')}<span class="label">Sign out</span></button></form>
				<p class="small muted who label">Signed in as {data.user.username}</p>
			</div>
		</nav>
		<main>
			<form class="search" method="GET" action="/search" role="search">
				<label class="sr-only" for="global-q">Search all collections</label>
				<input id="global-q" class="input" name="q" placeholder="Search everything you own" value={page.url.pathname === '/search' ? (page.url.searchParams.get('q') ?? '') : ''} />
			</form>
			{@render children()}
		</main>
	</div>
{:else}
	{@render children()}
{/if}

<style>
	.grouphead { display: flex; align-items: center; justify-content: space-between; }
	.grouphead .eyebrow { margin: 0; }
	.reorder { font: inherit; font-size: 11px; background: none; border: 0; color: var(--accent-text); cursor: pointer; padding: 2px 4px; border-radius: 4px; }
	.reorder:hover { text-decoration: underline; }
	.moving { cursor: default; }
	.arrows { margin-left: auto; display: flex; gap: 2px; }
	.arrows button { width: 26px; height: 26px; border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: 6px; cursor: pointer; font-size: 13px; }
	.arrows button:disabled { opacity: 0.3; cursor: default; }
	.arrows button:hover:not(:disabled) { border-color: var(--accent); }
	.cic { width: 20px; display: inline-grid; place-items: center; flex: none; }
	.count { margin-left: auto; background: var(--accent-soft); color: var(--accent-text); border-radius: 999px; padding: 0 8px; font-size: 12px; line-height: 20px; }
	.shell {
		display: flex;
		flex-wrap: wrap;
		min-height: 100vh;
	}
	nav {
		flex: 1 1 220px;
		max-width: 260px;
		background: var(--nav);
		border-right: 1px solid var(--border);
		padding: 20px 12px;
		display: flex;
		flex-direction: column;
		gap: 2px;
		transition: max-width 0.15s ease;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 4px;
		padding-bottom: 16px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 0 8px;
		font-family: var(--display);
		font-weight: 700;
		font-size: 22px;
		color: var(--text);
		text-decoration: none;
	}
	.collapse {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: none;
		color: var(--text-2);
		cursor: pointer;
		flex: none;
	}
	.collapse:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.group {
		margin: 16px 12px 6px;
	}
	.nav {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 42px;
		padding: 8px 12px;
		border-radius: 10px;
		color: var(--text);
		text-decoration: none;
		font-size: 15px;
	}
	.nav:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.nav.on {
		background: var(--border);
		font-weight: 600;
	}
	.ico {
		flex: none;
		color: var(--text-2);
	}
	.linkish {
		width: 100%;
		background: none;
		border: 0;
		font: inherit;
		cursor: pointer;
		text-align: left;
	}
	.foot {
		margin-top: auto;
		padding-top: 16px;
		border-top: 1px solid var(--border);
	}
	.who {
		padding: 8px 12px 0;
		margin: 0;
	}

	/* Collapsed: a narrow rail with icons and colour dots; names show as tooltips. */
	.collapsed nav {
		flex: 0 0 68px;
		max-width: 68px;
		padding: 20px 10px;
	}
	.collapsed .label {
		display: none;
	}
	.collapsed .top {
		flex-direction: column;
		gap: 12px;
	}
	.collapsed .brand {
		padding: 0;
	}
	.collapsed .nav {
		justify-content: center;
		padding: 8px 0;
	}
	.collapsed .group > * {
		display: none;
	}
	.collapsed .group {
		display: block;
		height: 1px;
		margin: 10px 4px;
		background: var(--border);
		font-size: 0;
	}

	main {
		flex: 999 1 560px;
		min-width: 0;
		padding: 28px 40px 64px;
	}
	.search {
		margin-bottom: 28px;
	}
	.mbar,
	.rail-only,
	.scrim {
		display: none;
	}
	.dot-count {
		position: absolute;
		top: -4px;
		right: -4px;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: 999px;
		background: var(--accent);
		color: #fff;
		font-size: 11px;
		line-height: 18px;
		text-align: center;
	}
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 40;
		border: 0;
		background: rgb(5 6 20 / 0.6);
	}
	/* Small screens: the open menu is a panel over the page, with names showing. */
	@media (max-width: 1024px) {
		.wide-only {
			display: none;
		}
		.rail-only,
		.drawer .scrim {
			display: grid;
		}
		.drawer nav {
			position: fixed;
			z-index: 50;
			inset: 0 auto 0 0;
			width: min(300px, 86vw);
			max-width: none;
			height: auto;
			padding: 20px 12px calc(20px + env(safe-area-inset-bottom));
			overflow-y: auto;
			overscroll-behavior: contain;
			box-shadow: 0 0 40px rgb(0 0 0 / 0.5);
		}
		.drawer nav .label {
			display: revert;
		}
		.drawer nav .count.label {
			display: inline-block;
		}
		.drawer nav .group > * {
			display: revert;
		}
		.drawer nav .group {
			display: flex;
			height: auto;
			margin: 16px 12px 6px;
			background: none;
			font-size: inherit;
		}
		.drawer nav .top {
			flex-direction: row;
		}
		.drawer nav .brand {
			padding: 0 8px;
		}
		.drawer nav .nav {
			justify-content: flex-start;
			padding: 8px 12px;
		}
	}
	/* Unfolded foldables and tablets: the icon rail, whatever the saved setting. */
	@media (min-width: 600px) and (max-width: 1024px) {
		nav {
			position: sticky;
			top: 0;
			height: 100vh;
			flex: 0 0 68px;
			max-width: 68px;
			padding: 20px 10px;
			overflow-y: auto;
		}
		.shell:not(.drawer) nav .label {
			display: none;
		}
		.shell:not(.drawer) .top {
			flex-direction: column;
			gap: 12px;
		}
		.shell:not(.drawer) .brand {
			padding: 0;
		}
		.shell:not(.drawer) nav .nav {
			justify-content: center;
			padding: 8px 0;
		}
		.shell:not(.drawer) nav .group > * {
			display: none;
		}
		.shell:not(.drawer) nav .group {
			display: block;
			height: 1px;
			margin: 10px 4px;
			background: var(--border);
			font-size: 0;
		}
		main {
			padding: 24px 24px 56px;
		}
	}
	/* Phones and folded foldables: a top bar, and the menu slides out from the left. */
	@media (max-width: 599px) {
		.shell {
			display: block;
		}
		.mbar {
			position: sticky;
			top: 0;
			z-index: 30;
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 8px;
			padding: calc(8px + env(safe-area-inset-top)) 12px 8px;
			background: var(--nav);
			border-bottom: 1px solid var(--border);
		}
		.mbar .brand {
			font-size: 19px;
			padding: 0;
		}
		.mbar .collapse {
			position: relative;
			width: 42px;
			height: 42px;
		}
		.shell:not(.drawer) nav {
			display: none;
		}
		main {
			padding: 16px 14px calc(48px + env(safe-area-inset-bottom));
		}
		.search {
			margin-bottom: 18px;
		}
	}
</style>
