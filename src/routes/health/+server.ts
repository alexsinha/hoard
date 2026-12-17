import { json } from '@sveltejs/kit';
import { getDb } from '$lib/server/db';

/** For Docker / Unraid health checks. Says nothing about your data. */
export function GET() {
	getDb().prepare('SELECT 1').get();
	return json({ ok: true });
}
