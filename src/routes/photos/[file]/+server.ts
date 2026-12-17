import { error } from '@sveltejs/kit';
import fs from 'node:fs';
import type { RequestHandler } from './$types';
import { photoPath } from '$lib/server/photos';

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };

// Signed-in only: the request guard in hooks.server.ts covers this path.
export const GET: RequestHandler = ({ params }) => {
	const p = photoPath(params.file);
	if (!p) error(404);
	return new Response(fs.readFileSync(p), {
		headers: {
			'Content-Type': TYPES[params.file.split('.').pop()!],
			'Cache-Control': 'private, max-age=31536000, immutable',
			'Content-Security-Policy': "default-src 'none'"
		}
	});
};
