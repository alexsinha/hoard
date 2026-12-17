import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({ out: 'build' }),
		// SvelteKit rejects cross-site form posts (CSRF) by checking the Origin header; that's on by default.
		// Behind SWAG, set ORIGIN=https://your.domain so the check knows the real address.
		// Content Security Policy: only this site's own scripts, styles, fonts and images.
		csp: {
			mode: 'auto',
			directives: {
				'default-src': ['self'],
				'script-src': ['self'],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'blob:', 'https://image.tmdb.org', 'https://static.metron.cloud', 'https://assets.hardcover.app', 'https://storage.googleapis.com'],
				'font-src': ['self'],
				'connect-src': ['self'],
				'frame-ancestors': ['none'],
				'form-action': ['self'],
				'base-uri': ['self'],
				'object-src': ['none']
			}
		}
	}
};

export default config;
