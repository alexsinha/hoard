import { COLLECTION_ICONS } from '$lib/icons';
import { getDb, type DB } from './db';
import { DETAIL_PLACES, FIELD_TYPES, STYLES, type Collection, type DetailPlace, type Field, type FieldType, type Item, type Status, type Style } from '$lib/types';

/* ---------- helpers ---------- */

export function slugify(s: string): string {
	return (
		s
			.toLowerCase()
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 48) || 'collection'
	);
}

export const fieldKey = (label: string) => slugify(label).replace(/-/g, '_') || 'field';

type CollectionRow = Omit<Collection, 'settings'> & { settings: string };
type FieldRow = Omit<Field, 'options' | 'inList' | 'detail'> & { options: string; in_list: number; detail: DetailPlace };
type ItemRow = Omit<Item, 'data'> & { data: string };

const toCollection = (r: CollectionRow): Collection => ({ ...r, settings: JSON.parse(r.settings) });
const toField = ({ in_list, ...r }: FieldRow): Field => ({ ...r, options: JSON.parse(r.options), inList: in_list !== 0, detail: DETAIL_PLACES.includes(r.detail) ? r.detail : 'grid' });
const toItem = (r: ItemRow): Item => ({ ...r, data: JSON.parse(r.data) });

/* ---------- collections ---------- */

export function listCollections(db: DB = getDb()) {
	const rows = db
		.prepare(
			`SELECT c.*,
			  (SELECT COUNT(*) FROM items i WHERE i.collection_id = c.id) AS item_count,
			  (SELECT COUNT(*) FROM items i WHERE i.collection_id = c.id AND i.status = 'have') AS have_count,
			  (SELECT COALESCE(SUM(i.quantity),0) FROM items i WHERE i.collection_id = c.id AND (i.status = 'have' OR i.status IS NULL)) AS quantity_sum
			 FROM collections c ORDER BY c.position, c.id`
		)
		.all() as (CollectionRow & { item_count: number; have_count: number; quantity_sum: number })[];
	return rows.map((r) => ({ ...toCollection(r), itemCount: r.item_count, haveCount: r.have_count, quantitySum: r.quantity_sum }));
}

export function getCollectionBySlug(slug: string, db: DB = getDb()): Collection | null {
	const r = db.prepare('SELECT * FROM collections WHERE slug = ?').get(slug) as CollectionRow | undefined;
	return r ? toCollection(r) : null;
}

export function getCollection(id: number, db: DB = getDb()): Collection | null {
	const r = db.prepare('SELECT * FROM collections WHERE id = ?').get(id) as CollectionRow | undefined;
	return r ? toCollection(r) : null;
}

function uniqueSlug(base: string, db: DB, exceptId?: number): string {
	let slug = slugify(base);
	let n = 2;
	const q = db.prepare('SELECT id FROM collections WHERE slug = ?');
	for (;;) {
		const hit = q.get(slug) as { id: number } | undefined;
		if (!hit || hit.id === exceptId) return slug;
		slug = `${slugify(base)}-${n++}`;
	}
}

export interface FieldInput {
	label: string;
	type: FieldType;
	options?: string[];
	key?: string;
	inList?: boolean;
	detail?: DetailPlace;
}

export interface CollectionInput {
	name: string;
	style: Style;
	color?: string;
	icon?: string;
	settings?: Record<string, unknown>;
	fields: FieldInput[];
}

export function validateCollection(input: CollectionInput): string | null {
	if (!input.name?.trim()) return 'Give the collection a name.';
	if (input.name.length > 80) return 'Keep the name under 80 characters.';
	if (!STYLES.includes(input.style)) return 'Pick a style.';
	if (input.color && !/^#[0-9a-fA-F]{6}$/.test(input.color)) return 'Colour must look like #8B7BFF.';
	if (input.icon && !(input.icon in COLLECTION_ICONS)) return 'Pick one of the listed icons.';
	if (!input.fields.length) return 'Add at least one field.';
	const keys = new Set<string>();
	for (const f of input.fields) {
		if (!f.label?.trim()) return 'Every field needs a name.';
		if (!FIELD_TYPES.includes(f.type)) return `Unknown field type for “${f.label}”.`;
		const k = f.key ?? fieldKey(f.label);
		if (keys.has(k)) return `Two fields are both called “${f.label}”.`;
		keys.add(k);
	}
	return null;
}

export function createCollection(input: CollectionInput, db: DB = getDb()): Collection {
	const problem = validateCollection(input);
	if (problem) throw new Error(problem);
	return db.transaction(() => {
		const pos = (db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM collections').get() as { p: number }).p;
		const info = db
			.prepare(
				'INSERT INTO collections (name, slug, style, color, icon, settings, position, created_at) VALUES (?,?,?,?,?,?,?,?)'
			)
			.run(
				input.name.trim(),
				uniqueSlug(input.name, db),
				input.style,
				input.color ?? '#8B7BFF',
				input.icon ?? 'dot',
				JSON.stringify(input.settings ?? {}),
				pos,
				Date.now()
			);
		const id = Number(info.lastInsertRowid);
		setFields(id, input.fields, db);
		return getCollection(id, db)!;
	})();
}

export function updateCollection(id: number, input: CollectionInput, db: DB = getDb()): Collection {
	const problem = validateCollection(input);
	if (problem) throw new Error(problem);
	return db.transaction(() => {
		db.prepare('UPDATE collections SET name = ?, slug = ?, style = ?, color = ?, icon = ?, settings = ? WHERE id = ?').run(
			input.name.trim(),
			uniqueSlug(input.name, db, id),
			input.style,
			input.color ?? '#8B7BFF',
			input.icon ?? 'dot',
			JSON.stringify(input.settings ?? getCollection(id, db)?.settings ?? {}),
			id
		);
		setFields(id, input.fields, db);
		return getCollection(id, db)!;
	})();
}

export function deleteCollection(id: number, db: DB = getDb()) {
	db.prepare('DELETE FROM collections WHERE id = ?').run(id);
}

/**
 * Replaces a collection's field list. Fields keep their key (and so their data) when the
 * input carries it; removed fields' values stay in item data but are no longer shown.
 */
function setFields(collectionId: number, fields: FieldInput[], db: DB) {
	db.prepare('DELETE FROM fields WHERE collection_id = ?').run(collectionId);
	const ins = db.prepare('INSERT INTO fields (collection_id, key, label, type, options, position, in_list, detail) VALUES (?,?,?,?,?,?,?,?)');
	fields.forEach((f, i) =>
		ins.run(collectionId, f.key ?? fieldKey(f.label), f.label.trim(), f.type, JSON.stringify(f.options ?? []), i, i === 0 || f.inList !== false ? 1 : 0, f.detail && DETAIL_PLACES.includes(f.detail) ? f.detail : f.type === 'longtext' ? 'row' : 'grid')
	);
}

export function listFields(collectionId: number, db: DB = getDb()): Field[] {
	return (db.prepare('SELECT * FROM fields WHERE collection_id = ? ORDER BY position').all(collectionId) as FieldRow[]).map(
		toField
	);
}

/* ---------- values ---------- */

/** Turns a raw form or spreadsheet value into the stored value for a field type. Returns undefined for "leave blank". */
export function coerceValue(type: FieldType, raw: unknown): { value?: unknown; error?: string } {
	if (raw === null || raw === undefined) return {};
	// Blank, or a placeholder people type for "none" (the pins sheet uses "-" for cafes that are still open).
	if (typeof raw === 'string' && ['', '-', '—', '–', 'n/a', 'na'].includes(raw.trim().toLowerCase())) return {};
	switch (type) {
		case 'text':
		case 'longtext':
		case 'select':
			if (raw instanceof Date) return { value: raw.toISOString().slice(0, 10) };
			return { value: String(raw).trim() };
		case 'url': {
			const s = String(raw).trim();
			return /^https?:\/\//i.test(s) ? { value: s } : { error: `“${s}” isn't a web link` };
		}
		case 'number':
		case 'money':
		case 'rating': {
			if (raw instanceof Date) return { error: 'expected a number but found a date' };
			const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/[$,\s]/g, ''));
			if (!Number.isFinite(n)) return { error: `“${raw}” isn't a number` };
			if (type === 'rating' && (n < 0 || n > 10)) return { error: `rating ${n} is outside 0–10` };
			return { value: type === 'money' ? Math.round(n * 100) / 100 : n };
		}
		case 'boolean': {
			if (typeof raw === 'boolean') return { value: raw };
			const s = String(raw).trim().toLowerCase();
			return { value: !['no', 'n', 'false', '0', 'off'].includes(s) };
		}
		case 'date': {
			if (raw instanceof Date) return { value: raw.toISOString().slice(0, 10) };
			const s = String(raw).trim();
			if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { value: s };
			const dmy = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/); // 15.11.1989 (day first, as in the pins sheet)
			if (dmy) return { value: `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` };
			const t = Date.parse(s);
			return Number.isNaN(t) ? { error: `“${s}” isn't a date` } : { value: new Date(t).toISOString().slice(0, 10) };
		}
		case 'time': {
			if (raw instanceof Date) return { value: raw.toISOString().slice(11, 16) };
			const m = String(raw).trim().match(/^(\d{1,2}):(\d{2})/);
			return m ? { value: `${m[1].padStart(2, '0')}:${m[2]}` } : { error: `“${raw}” isn't a time` };
		}
		case 'tags': {
			const list = Array.isArray(raw) ? raw : String(raw).split(',');
			return { value: list.map((t) => String(t).trim()).filter(Boolean) };
		}
	}
}

/* ---------- items ---------- */

export interface ItemInput {
	status: Status | null;
	quantity: number;
	data: Record<string, unknown>;
	notes: string;
	importBatch?: string;
	source?: string | null;
	sourceId?: string | null;
}

export function defaultStatus(style: Style): Status | null {
	return style === 'log' ? null : 'have';
}

export function createItem(collectionId: number, input: ItemInput, db: DB = getDb()): number {
	const now = Date.now();
	const info = db
		.prepare(
			'INSERT INTO items (collection_id, status, quantity, data, notes, import_batch, source, source_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)'
		)
		.run(
			collectionId,
			input.status,
			Math.max(0, Math.floor(input.quantity || 0)),
			JSON.stringify(input.data),
			input.notes ?? '',
			input.importBatch ?? null,
			input.source ?? null,
			input.sourceId ?? null,
			now,
			now
		);
	return Number(info.lastInsertRowid);
}

export function updateItem(id: number, input: ItemInput, db: DB = getDb()) {
	db.prepare('UPDATE items SET status = ?, quantity = ?, data = ?, notes = ?, updated_at = ? WHERE id = ?').run(
		input.status,
		Math.max(0, Math.floor(input.quantity || 0)),
		JSON.stringify(input.data),
		input.notes ?? '',
		Date.now(),
		id
	);
}

export function setItemStatus(id: number, status: Status | null, db: DB = getDb()) {
	db.prepare('UPDATE items SET status = ?, updated_at = ? WHERE id = ?').run(status, Date.now(), id);
}

/** Adds or removes copies. Reaching 0 marks a checklist item missing; going from 0 to 1 marks it have. */
export function changeQuantity(id: number, delta: number, db: DB = getDb()): number | null {
	const item = getItem(id, db);
	if (!item) return null;
	const q = Math.max(0, Math.min(9999, item.quantity + Math.sign(delta)));
	let status = item.status;
	if (status !== null) {
		if (q === 0) status = 'missing';
		else if (item.quantity === 0 || status === 'missing') status = 'have';
	}
	db.prepare('UPDATE items SET quantity = ?, status = ?, updated_at = ? WHERE id = ?').run(q, status, Date.now(), id);
	return q;
}

export function deleteItem(id: number, db: DB = getDb()) {
	db.prepare('DELETE FROM items WHERE id = ?').run(id);
}

export function getItem(id: number, db: DB = getDb()): Item | null {
	const r = db.prepare('SELECT * FROM items WHERE id = ?').get(id) as ItemRow | undefined;
	return r ? toItem(r) : null;
}

export function listItems(collectionId: number, db: DB = getDb()): Item[] {
	return (db.prepare('SELECT * FROM items WHERE collection_id = ? ORDER BY id').all(collectionId) as ItemRow[]).map(toItem);
}

export function recentItems(limit = 8, db: DB = getDb()) {
	const rows = db
		.prepare(
			`SELECT i.*, c.name AS collection_name, c.slug AS collection_slug, c.color AS collection_color
			 FROM items i JOIN collections c ON c.id = i.collection_id ORDER BY i.updated_at DESC, i.id DESC LIMIT ?`
		)
		.all(limit) as (ItemRow & { collection_name: string; collection_slug: string; collection_color: string })[];
	return rows.map((r) => ({ ...toItem(r), collectionName: r.collection_name, collectionSlug: r.collection_slug, collectionColor: r.collection_color }));
}

/** Searches every collection's item values and notes. */
export function searchItems(q: string, limit = 50, db: DB = getDb()) {
	const like = `%${q.replace(/[%_\\]/g, (c) => '\\' + c)}%`;
	const rows = db
		.prepare(
			`SELECT i.*, c.name AS collection_name, c.slug AS collection_slug, c.color AS collection_color
			 FROM items i JOIN collections c ON c.id = i.collection_id
			 WHERE i.data LIKE ? ESCAPE '\\' OR i.notes LIKE ? ESCAPE '\\'
			 ORDER BY i.updated_at DESC LIMIT ?`
		)
		.all(like, like, limit) as (ItemRow & { collection_name: string; collection_slug: string; collection_color: string })[];
	return rows.map((r) => ({ ...toItem(r), collectionName: r.collection_name, collectionSlug: r.collection_slug, collectionColor: r.collection_color }));
}

export function undoImport(collectionId: number, batch: string, db: DB = getDb()): number {
	return db.prepare('DELETE FROM items WHERE collection_id = ? AND import_batch = ?').run(collectionId, batch).changes;
}

/** Moves a collection one place up (-1) or down (1) in the side menu. */
export function moveCollection(slug: string, dir: -1 | 1, db: DB = getDb()) {
	const rows = db.prepare('SELECT id, slug FROM collections ORDER BY position, id').all() as { id: number; slug: string }[];
	const i = rows.findIndex((r) => r.slug === slug);
	const j = i + dir;
	if (i < 0 || j < 0 || j >= rows.length) return;
	[rows[i], rows[j]] = [rows[j], rows[i]];
	const set = db.prepare('UPDATE collections SET position = ? WHERE id = ?');
	db.transaction(() => rows.forEach((r, n) => set.run(n, r.id)))();
}
