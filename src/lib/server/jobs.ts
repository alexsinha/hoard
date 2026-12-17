import { SourceError } from './sources';

/** Background work on one collection (fetching posters, filling in comic details), shown as progress on its page. */
export interface JobStatus {
	label: string; // e.g. "Fetching posters and details from TMDB"
	running: boolean;
	total: number;
	done: number;
	updated: number;
	notFound: string[];
	error: string | null;
	finishedAt: number | null;
}

const jobs = new Map<number, JobStatus>();

export const jobStatus = (collectionId: number): JobStatus | null => jobs.get(collectionId) ?? null;

export const newStatus = (label: string): JobStatus => ({ label, running: true, total: 0, done: 0, updated: 0, notFound: [], error: null, finishedAt: null });

/** Starts `work` unless a job is already running for the collection; returns the status either way. */
export function startJob(collectionId: number, label: string, work: (s: JobStatus) => Promise<void>): JobStatus {
	const running = jobs.get(collectionId);
	if (running?.running) return running;
	const status = newStatus(label);
	jobs.set(collectionId, status);
	work(status)
		.catch((e) => {
			status.error = e instanceof SourceError ? e.message : 'Something went wrong. Try again in a bit.';
			if (!(e instanceof SourceError)) console.error(`[hoard] ${label} failed`, e);
		})
		.finally(() => {
			status.running = false;
			status.finishedAt = Date.now();
		});
	return status;
}

/** Records a job that couldn't start, such as a missing key. */
export function failJob(collectionId: number, label: string, error: string): JobStatus {
	const s = { ...newStatus(label), running: false, error, finishedAt: Date.now() };
	jobs.set(collectionId, s);
	return s;
}
