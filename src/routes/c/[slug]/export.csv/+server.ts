import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getCollectionBySlug, listFields, listItems } from '$lib/server/collections';
import { formatValue } from '$lib/types';

const cell = (v: string) => {
	// Stops spreadsheet apps from running a value as a formula.
	const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
	return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const GET: RequestHandler = ({ params }) => {
	const c = getCollectionBySlug(params.slug);
	if (!c) error(404);
	const fields = listFields(c.id);
	const head = [...fields.map((f) => f.label), ...(c.style === 'log' ? [] : ['Status', 'Quantity']), 'Notes'];
	const lines = [head.map(cell).join(',')];
	for (const i of listItems(c.id)) {
		const vals = fields.map((f) => (f.type === 'money' || f.type === 'rating' || f.type === 'date' ? String(i.data[f.key] ?? '') : formatValue(f.type, i.data[f.key])));
		if (c.style !== 'log') vals.push(i.status ?? '', String(i.quantity));
		vals.push(i.notes);
		lines.push(vals.map(cell).join(','));
	}
	return new Response('\uFEFF' + lines.join('\r\n'), {
		headers: {
			'Content-Type': 'text/csv; charset=utf-8',
			'Content-Disposition': `attachment; filename="${c.slug}.csv"`
		}
	});
};
