/** Regal Unlimited math: what visits would have cost at the box office versus what the plan cost. */
export interface PriceRow {
	from: string; // YYYY-MM-DD the price took effect
	monthlyFee: number;
	ticketPrice: number;
}

export interface MonthStat {
	month: string; // YYYY-MM
	visits: number;
	value: number; // visits at ticket prices
	fee: number; // plan cost that month (0 before the plan started)
	saved: number;
}

export interface YearStat {
	year: string;
	visits: number;
	value: number;
	fee: number;
	saved: number;
	months: MonthStat[];
}

const sorted = (prices: PriceRow[]) => [...prices].sort((a, b) => a.from.localeCompare(b.from));

/** The price row in effect on a date (the latest one starting on or before it), or null before the first. */
export function priceOn(prices: PriceRow[], date: string): PriceRow | null {
	let hit: PriceRow | null = null;
	for (const p of sorted(prices)) if (p.from <= date) hit = p;
	return hit;
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Builds per-year, per-month figures. A month is charged the fee in effect on its first day (or on the plan's
 * start date for the first month), counting only up to the current month. Visits before the plan started are
 * valued at the earliest ticket price but don't count toward savings.
 */
export function regalStats(visitDates: string[], prices: PriceRow[], today = new Date().toLocaleDateString('en-CA')): YearStat[] {
	if (!prices.length) return [];
	const first = sorted(prices)[0];
	const start = first.from;
	const startMonth = start.slice(0, 7);
	const thisMonth = today.slice(0, 7);
	const byMonth = new Map<string, string[]>();
	for (const d of visitDates) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
		const m = d.slice(0, 7);
		byMonth.set(m, [...(byMonth.get(m) ?? []), d]);
	}
	const firstYear = Math.min(Number(start.slice(0, 4)), ...[...byMonth.keys()].map((m) => Number(m.slice(0, 4))));
	const lastYear = Number(thisMonth.slice(0, 4));
	const years: YearStat[] = [];
	for (let y = firstYear; y <= lastYear; y++) {
		const months: MonthStat[] = [];
		for (let mo = 1; mo <= 12; mo++) {
			const month = `${y}-${String(mo).padStart(2, '0')}`;
			if (month > thisMonth) break;
			const dates = byMonth.get(month) ?? [];
			const value = dates.reduce((s, d) => s + (priceOn(prices, d) ?? first).ticketPrice, 0);
			const onPlan = month >= startMonth;
			const fee = onPlan ? (priceOn(prices, month === startMonth ? start : `${month}-01`) ?? first).monthlyFee : 0;
			months.push({ month, visits: dates.length, value: round(value), fee, saved: onPlan ? round(value - fee) : 0 });
		}
		const sum = (k: 'visits' | 'value' | 'fee' | 'saved') => round(months.reduce((s, m) => s + m[k], 0));
		const ys = { year: String(y), visits: sum('visits'), value: sum('value'), fee: sum('fee'), saved: sum('saved'), months };
		if (ys.visits || ys.fee) years.push(ys);
	}
	return years;
}

export const money = (n: number) =>
	(n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
