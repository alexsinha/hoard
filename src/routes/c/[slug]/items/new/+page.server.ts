import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createItem, getCollectionBySlug, listFields } from '$lib/server/collections';
import { readItemForm } from '$lib/server/forms';
import { savePhoto } from '$lib/server/photos';
import { SOURCE_INFO, SourceError, downloadCover, search, sourceFor, tokenFor, type SourceResult } from '$lib/server/sources';
import { getRelease, setReleaseState } from '$lib/server/releases';
import { getDb } from '$lib/server/db';

/** The item already in the collection for a lookup result, if any, so you don't add it twice. */
const existingFor = (collectionId: number, source: string, sourceId: string) =>
	(getDb().prepare('SELECT id FROM items WHERE collection_id = ? AND source = ? AND source_id = ? LIMIT 1').get(collectionId, source, sourceId) as { id: number } | undefined)?.id ?? null;
import type { Field } from '$lib/types';

const safeJson = (s: string): Record<string, unknown> => {
	try {
		const v = JSON.parse(s);
		return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
	} catch {
		return {};
	}
};

/** Turns a lookup result into form values for the fields the collection has. */
function prefillFrom(r: SourceResult, fields: Field[]): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const f of fields) {
		const v = r.values[f.key];
		if (v === undefined || v === null || v === '') continue;
		if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) continue;
		out[f.key] = v;
	}
	// The first field always gets something, e.g. "Name" on a custom collection.
	if (fields[0] && out[fields[0].key] === undefined) out[fields[0].key] = r.values.title ?? r.title;
	return out;
}

export const load: PageServerLoad = async ({ url, parent }) => {
	const { collection, fields } = await parent();
	const source = sourceFor(collection);
	const lookup = source ? { source, name: SOURCE_INFO[source].name, hasKey: !!tokenFor(source) } : null;
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
	const writer = (url.searchParams.get('writer') ?? '').trim().slice(0, 80);
	// Metron lookups can be narrowed to one writer: "Star Wars by Charles Soule".
	const query = source === 'metron' && writer ? `${q} by ${writer}`.trim() : q;
	const pick = url.searchParams.get('pick');
	const fromRelease = Number(url.searchParams.get('release'));
	let results: SourceResult[] = [];
	let lookupError = '';
	let picked: SourceResult | null = null;

	if (fromRelease) {
		const r = getRelease(fromRelease);
		if (r && r.collection_id === collection.id) {
			picked = {
				source: r.source as SourceResult['source'],
				sourceId: r.source_id,
				title: r.title,
				subtitle: r.format,
				date: r.release_date,
				coverUrl: r.cover_url,
				format: r.format,
				values: { title: r.title, ...safeJson(r.data) }
			};
		}
	} else if (source && query && lookup?.hasKey) {
		try {
			results = await search(source, query, collection);
			if (pick !== null) picked = results.find((r) => r.sourceId === pick) ?? null;
		} catch (e) {
			lookupError = e instanceof SourceError ? e.message : `Couldn't reach ${SOURCE_INFO[source].name}. Try again in a bit.`;
			if (!(e instanceof SourceError)) console.error('[hoard] lookup failed', e);
		}
	}

	return {
		lookup,
		q,
		writer,
		results: picked ? [] : results.map((r) => ({ ...r, existing: existingFor(collection.id, r.source, r.sourceId) })),
		lookupError,
		picked: picked && {
			source: picked.source,
			sourceId: picked.sourceId,
			title: picked.title,
			coverUrl: picked.coverUrl,
			values: prefillFrom(picked, fields),
			existing: existingFor(collection.id, picked.source, picked.sourceId)
		},
		releaseId: picked && fromRelease ? fromRelease : null
	};
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const collection = getCollectionBySlug(params.slug);
		if (!collection) redirect(303, '/');
		const f = await request.formData();
		const { input, error } = readItemForm(f, collection, listFields(collection.id));
		if (!input) return fail(400, { error });
		const source = String(f.get('source') ?? '');
		const sourceId = String(f.get('source_id') ?? '').slice(0, 100);
		if (source in SOURCE_INFO && sourceId) {
			input.source = source;
			input.sourceId = sourceId;
		}
		const id = createItem(collection.id, input);
		const releaseId = Number(f.get('release_id'));
		if (releaseId) {
			const r = getRelease(releaseId);
			if (r && r.collection_id === collection.id) setReleaseState(releaseId, 'want');
		}
		const photo = f.get('photo');
		let photoErr: string | null = null;
		if (photo instanceof File && photo.size > 0) {
			photoErr = await savePhoto(id, photo);
		} else if (input.source && f.get('use_cover') === 'on') {
			// Only allow-listed image hosts over https; anything else is ignored.
			const buf = await downloadCover(String(f.get('cover_url') ?? '')).catch(() => null);
			if (buf) photoErr = await savePhoto(id, buf);
		}
		if (photoErr) redirect(303, `/c/${collection.slug}/items/${id}?photoError=${encodeURIComponent(photoErr)}`);
		redirect(303, f.get('again') ? `/c/${collection.slug}/items/new` : `/c/${collection.slug}`);
	}
};
