import type { CollectionInput } from './collections';
import { coerceValue, defaultStatus } from './collections';
import { STATUSES, type Collection, type Field, type Status } from '$lib/types';
import type { ItemInput } from './collections';
/** Reads the collection builder's JSON payload. */
export function readCollectionPayload(f: FormData): CollectionInput {
	try {
		const p = JSON.parse(String(f.get('payload') ?? '{}'));
		return {
			name: String(p.name ?? ''),
			style: p.style,
			color: p.color,
			icon: typeof p.icon === 'string' ? p.icon : undefined,
			fields: Array.isArray(p.fields)
				? p.fields.map((x: { label?: unknown; type?: unknown; options?: unknown; key?: unknown; inList?: unknown; detail?: unknown }) => ({
						label: String(x.label ?? ''),
						type: x.type,
						options: Array.isArray(x.options) ? x.options.map(String) : [],
						key: typeof x.key === 'string' && x.key ? x.key : undefined,
						inList: x.inList !== false,
						detail: x.detail === 'row' || x.detail === 'hidden' || x.detail === 'grid' ? x.detail : undefined
					}))
				: []
		};
	} catch {
		return { name: '', style: 'owned', fields: [] };
	}
}


/** Reads the item form. Returns the input, or a message naming the first bad field. */
export function readItemForm(f: FormData, collection: Collection, fields: Field[]): { input?: ItemInput; error?: string } {
	const data: Record<string, unknown> = {};
	for (const field of fields) {
		const raw = field.type === 'boolean' ? f.get(`f_${field.key}`) === 'on' : f.get(`f_${field.key}`);
		if (field.type === 'boolean') {
			data[field.key] = raw;
			continue;
		}
		const { value, error } = coerceValue(field.type, typeof raw === 'string' ? raw : null);
		if (error) return { error: `${field.label}: ${error}.` };
		if (value !== undefined) data[field.key] = value;
	}
	const first = fields[0];
	if (first && (data[first.key] === undefined || data[first.key] === '')) return { error: `${first.label} can't be empty.` };
	const s = String(f.get('status') ?? '');
	const status: Status | null = STATUSES.includes(s as Status) ? (s as Status) : defaultStatus(collection.style);
	const q = Number(f.get('quantity') ?? 1);
	return {
		input: {
			status: collection.style === 'log' ? null : status,
			quantity: status === 'missing' ? 0 : Number.isFinite(q) ? q : 1,
			data,
			notes: String(f.get('notes') ?? '').slice(0, 20000)
		}
	};
}
