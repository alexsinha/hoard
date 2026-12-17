export const STYLES = ['owned', 'checklist', 'log'] as const;
export type Style = (typeof STYLES)[number];

export const STATUSES = ['have', 'want', 'missing'] as const;
export type Status = (typeof STATUSES)[number];

export const FIELD_TYPES = [
	'text',
	'longtext',
	'number',
	'money',
	'date',
	'time',
	'rating',
	'boolean',
	'select',
	'tags',
	'url'
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
	text: 'Text',
	longtext: 'Long text',
	number: 'Number',
	money: 'Money',
	date: 'Date',
	time: 'Time',
	rating: 'Rating (out of 10)',
	boolean: 'Yes / no',
	select: 'One of a list',
	tags: 'Tags',
	url: 'Link'
};

export const STYLE_INFO: Record<Style, { label: string; desc: string }> = {
	owned: { label: 'Owned', desc: 'Things you have, with a count' },
	checklist: { label: 'Checklist', desc: 'A full list, marked have, want or missing' },
	log: { label: 'Log', desc: 'Dated events, like theater visits' }
};

export const STATUS_LABELS: Record<Status, string> = { have: 'Have', want: 'Want', missing: 'Missing' };

export interface Collection {
	id: number;
	name: string;
	slug: string;
	style: Style;
	color: string;
	icon: string;
	settings: Record<string, unknown>;
	position: number;
	created_at: number;
}

export interface Field {
	id: number;
	collection_id: number;
	key: string;
	label: string;
	type: FieldType;
	options: string[];
	position: number;
	/** Shown as a column in the table and on grid cards. Every field shows on the item's own page. */
	inList: boolean;
	/** Where it shows on the item's own page: in the grid of facts, on its own full-width row below them, or not at all. */
	detail: DetailPlace;
}

export type DetailPlace = 'grid' | 'row' | 'hidden';
export const DETAIL_PLACES: DetailPlace[] = ['grid', 'row', 'hidden'];

export interface Item {
	id: number;
	collection_id: number;
	status: Status | null;
	quantity: number;
	data: Record<string, unknown>;
	notes: string;
	import_batch: string | null;
	source?: string | null;
	source_id?: string | null;
	created_at: number;
	updated_at: number;
}

export const PALETTE = ['#8B7BFF', '#7FB2FF', '#6FD3F0', '#E08AE8', '#C7A6FF', '#5E8BFF', '#A5B4FC', '#F0ABFC'];

/** Shows a stored value the way a person reads it. */
export function formatValue(type: FieldType, v: unknown): string {
	if (v === null || v === undefined || v === '') return '';
	switch (type) {
		case 'money':
			return typeof v === 'number' ? v.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : String(v);
		case 'boolean':
			return v ? 'Yes' : 'No';
		case 'rating':
			return `${v}/10`;
		case 'tags':
			return Array.isArray(v) ? v.join(', ') : String(v);
		case 'date': {
			const s = String(v);
			const d = new Date(s + 'T00:00:00Z');
			return Number.isNaN(d.getTime())
				? s
				: d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
		}
		default:
			return String(v);
	}
}

/** The item's name: the first field's value, or a fallback. */
export function itemTitle(fields: Field[], item: Pick<Item, 'data' | 'id'>): string {
	// Comics are named by series and issue, e.g. "Star Wars (2020) #12".
	const issue = item.data.issue;
	if (fields[0]?.key === 'series' && item.data.series && issue !== undefined && issue !== null && issue !== '' && fields.some((f) => f.key === 'issue'))
		return `${item.data.series} #${issue}`;
	for (const f of fields) {
		const v = item.data[f.key];
		if (v !== undefined && v !== null && v !== '') return formatValue(f.type, v);
	}
	return `Item ${item.id}`;
}
