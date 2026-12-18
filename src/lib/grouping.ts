import type { Collection, Field } from './types';
import { formatValue } from './types';

/** How a collection's items are put into collapsible groups. Stored in settings.groupBy as "key", "key:year" or "key:month". */
export interface GroupSpec {
	field: Field;
	mode: 'value' | 'year' | 'month';
}

export interface GroupKey {
	key: string;
	label: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The choices offered in collection settings. */
export function groupOptions(fields: Field[]): { value: string; label: string }[] {
	const out = [{ value: '', label: "Don't group" }];
	for (const f of fields) {
		if (f.type === 'longtext' || f.type === 'url') continue;
		if (f.type === 'date') {
			out.push({ value: `${f.key}:year`, label: `${f.label}: by year` });
			out.push({ value: `${f.key}:month`, label: `${f.label}: by year, then month` });
		} else out.push({ value: f.key, label: f.label });
	}
	return out;
}

export function groupSpec(c: Collection, fields: Field[]): GroupSpec | null {
	const raw = c.settings.groupBy;
	if (raw === undefined) {
		// Logs with a date group by year and month unless told otherwise.
		const d = fields.find((f) => f.type === 'date');
		return c.style === 'log' && d ? { field: d, mode: 'month' } : null;
	}
	if (typeof raw !== 'string' || !raw) return null;
	const [key, mode] = raw.split(':');
	const field = fields.find((f) => f.key === key);
	if (!field) return null;
	if (field.type === 'date') return { field, mode: mode === 'year' ? 'year' : 'month' };
	return { field, mode: 'value' };
}

/** One key per level: [year, month] for "by year, then month", otherwise one. */
export function groupKeys(spec: GroupSpec, value: unknown): GroupKey[] {
	const none = { key: '~none', label: `No ${spec.field.label.toLowerCase()}` };
	if (spec.mode !== 'value') {
		if (typeof value !== 'string' || !/^\d{4}-\d{2}/.test(value)) return spec.mode === 'month' ? [none, none] : [none];
		const y = { key: value.slice(0, 4), label: value.slice(0, 4) };
		if (spec.mode === 'year') return [y];
		return [y, { key: value.slice(0, 7), label: MONTHS[Number(value.slice(5, 7)) - 1] ?? value.slice(5, 7) }];
	}
	if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return [none];
	const v = Array.isArray(value) ? value[0] : value;
	const label = spec.field.type === 'boolean' ? (v ? spec.field.label : `Not ${spec.field.label.toLowerCase()}`) : formatValue(spec.field.type, v);
	const key = typeof v === 'number' ? String(v).padStart(12, '0') : String(v).toLowerCase();
	return [{ key, label }];
}

/** Compares group keys; empty groups go last. Dates follow `desc`, other values sort A to Z (numbers by size). */
export function compareGroups(a: GroupKey[], b: GroupKey[], desc: boolean): number {
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		const x = a[i]?.key ?? '';
		const y = b[i]?.key ?? '';
		if (x === y) continue;
		if (x === '~none') return 1;
		if (y === '~none') return -1;
		const c = x.localeCompare(y, undefined, { numeric: true });
		return desc ? -c : c;
	}
	return 0;
}

/** The separate values in a field: tags as they are, people listed with commas or "and" split apart. */
export const facetValues = (v: unknown): string[] =>
	Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === 'string' ? v.split(/\s*[,;&]\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean) : [];
