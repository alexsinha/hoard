<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import Logo from '$lib/components/Logo.svelte';
	import { page } from '$app/state';

	let { data, children } = $props();
	const active = (href: string) => (href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Hoard</title>
</svelte:head>

{#if data.user}
	<div class="shell">
		<nav aria-label="Main">
			<a class="brand" href="/"><Logo /> <span>Hoard</span></a>
			<a class="nav" class:on={active('/')} href="/">Home</a>
			<p class="eyebrow muted group">Collections</p>
			{#each data.collections as c (c.slug)}
				<a class="nav" class:on={active(`/c/${c.slug}`)} href={`/c/${c.slug}`}>
					<span class="dot" style:background={c.color}></span>{c.name}
				</a>
			{/each}
			<a class="nav" class:on={active('/c/new')} href="/c/new">+ New collection</a>
			<div class="foot">
				<a class="nav" class:on={active('/settings')} href="/settings">Settings</a>
				<form method="POST" action="/logout"><button class="nav linkish">Sign out</button></form>
				<p class="small muted who">Signed in as {data.user.username}</p>
			</div>
		</nav>
		<main>
			<form class="search" method="GET" action="/search" role="search">
				<label class="sr-only" for="global-q">Search all collections</label>
				<input id="global-q" class="input" name="q" placeholder="Search everything you own" value={page.url.searchParams.get('q') ?? ''} />
			</form>
			{@render children()}
		</main>
	</div>
{:else}
	{@render children()}
{/if}

<style>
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
		padding: 24px 16px;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 0 8px 20px;
		font-family: var(--display);
		font-weight: 700;
		font-size: 22px;
		color: var(--text);
		text-decoration: none;
	}
	.group {
		margin: 16px 12px 6px;
	}
	.nav {
		display: flex;
		align-items: center;
		gap: 10px;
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
	.linkish {
		width: 100%;
		background: none;
		border: 0;
		font: inherit;
		cursor: pointer;
		text-align: left;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex: none;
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
	main {
		flex: 999 1 560px;
		min-width: 0;
		padding: 28px 40px 64px;
	}
	.search {
		margin-bottom: 28px;
	}
	@media (max-width: 720px) {
		nav {
			max-width: none;
			flex-basis: 100%;
		}
		main {
			padding: 20px 16px 48px;
		}
	}
</style>
