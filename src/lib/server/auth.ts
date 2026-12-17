import { hash, verify } from '@node-rs/argon2';
import { TOTP, Secret } from 'otpauth';
import crypto from 'node:crypto';
import { getDb, type DB } from './db';

export interface User {
	id: number;
	username: string;
	totpEnabled: boolean;
}

export const MIN_PASSWORD_LENGTH = 12;
export const SESSION_IDLE_MS = 7 * 24 * 3600 * 1000; // sign out after a week unused
export const SESSION_MAX_MS = 30 * 24 * 3600 * 1000; // and always after 30 days
export const PENDING_MFA_MS = 5 * 60 * 1000; // five minutes to type the code
export const LOCK_WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILS_PER_USER = 5;
export const MAX_FAILS_PER_IP = 20;

// Argon2id with OWASP-recommended parameters (19 MiB, 2 passes).
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (pw: string) => hash(pw, ARGON);
export const verifyPassword = (stored: string, pw: string) => verify(stored, pw).catch(() => false);

export function passwordProblem(pw: string): string | null {
	if (pw.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
	if (pw.length > 256) return 'That password is too long.';
	return null;
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');

/* ---------- users ---------- */

type UserRow = {
	id: number;
	username: string;
	password_hash: string;
	totp_secret: string | null;
	totp_enabled: number;
	recovery_codes: string;
};

const toUser = (r: UserRow): User => ({ id: r.id, username: r.username, totpEnabled: !!r.totp_enabled });

export function userCount(db: DB = getDb()): number {
	return (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
}

export async function createUser(username: string, password: string, db: DB = getDb()): Promise<User> {
	const ph = await hashPassword(password);
	const info = db
		.prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)')
		.run(username.trim(), ph, Date.now());
	return { id: Number(info.lastInsertRowid), username: username.trim(), totpEnabled: false };
}

function getUserRow(id: number, db: DB): UserRow | undefined {
	return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
}

export async function changePassword(userId: number, current: string, next: string, db: DB = getDb()) {
	const row = getUserRow(userId, db);
	if (!row || !(await verifyPassword(row.password_hash, current))) return 'Current password is wrong.';
	const problem = passwordProblem(next);
	if (problem) return problem;
	db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(next), userId);
	forgetAllDevices(userId, db);
	return null;
}

/* ---------- lockout ---------- */

export function isLocked(scopes: string[], db: DB = getDb(), now = Date.now()): boolean {
	const since = now - LOCK_WINDOW_MS;
	const q = db.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE scope = ? AND at > ?');
	return scopes.some((s) => {
		const n = (q.get(s, since) as { n: number }).n;
		return n >= (s.startsWith('ip:') ? MAX_FAILS_PER_IP : MAX_FAILS_PER_USER);
	});
}

export function recordFailure(scopes: string[], db: DB = getDb(), now = Date.now()) {
	const ins = db.prepare('INSERT INTO login_attempts (scope, at) VALUES (?, ?)');
	for (const s of scopes) ins.run(s, now);
	db.prepare('DELETE FROM login_attempts WHERE at < ?').run(now - 24 * 3600 * 1000);
}

export function clearFailures(scopes: string[], db: DB = getDb()) {
	const del = db.prepare('DELETE FROM login_attempts WHERE scope = ?');
	for (const s of scopes) del.run(s);
}

export const lockScopes = (username: string, ip: string) => [`user:${username.trim().toLowerCase()}`, `ip:${ip}`];

/**
 * Checks a username and password. Always spends the same hashing time, so an unknown
 * username can't be told apart from a wrong password.
 */
const DUMMY_HASH = hashPassword('not-a-real-password-' + randomToken());
export async function checkCredentials(username: string, password: string, db: DB = getDb()): Promise<User | null> {
	const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username.trim()) as UserRow | undefined;
	if (!row) {
		await verifyPassword(await DUMMY_HASH, password);
		return null;
	}
	return (await verifyPassword(row.password_hash, password)) ? toUser(row) : null;
}

/* ---------- sessions ---------- */

export function createSession(
	userId: number,
	opts: { mfaPending: boolean; userAgent?: string; ip?: string },
	db: DB = getDb()
): string {
	const token = randomToken();
	const now = Date.now();
	db.prepare(
		`INSERT INTO sessions (id_hash, user_id, mfa_pending, created_at, last_seen, expires_at, user_agent, ip)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
	).run(
		sha256(token),
		userId,
		opts.mfaPending ? 1 : 0,
		now,
		now,
		now + (opts.mfaPending ? PENDING_MFA_MS : SESSION_MAX_MS),
		opts.userAgent?.slice(0, 200) ?? null,
		opts.ip ?? null
	);
	return token;
}

export function validateSession(
	token: string,
	db: DB = getDb(),
	now = Date.now()
): { user: User; mfaPending: boolean; idHash: string } | null {
	const idHash = sha256(token);
	const row = db
		.prepare(
			`SELECT s.*, u.username, u.totp_enabled FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?`
		)
		.get(idHash) as
		| { user_id: number; mfa_pending: number; last_seen: number; expires_at: number; username: string; totp_enabled: number }
		| undefined;
	if (!row) return null;
	const idle = !row.mfa_pending && now - row.last_seen > SESSION_IDLE_MS;
	if (now > row.expires_at || idle) {
		db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(idHash);
		return null;
	}
	if (now - row.last_seen > 60_000) db.prepare('UPDATE sessions SET last_seen = ? WHERE id_hash = ?').run(now, idHash);
	return {
		user: { id: row.user_id, username: row.username, totpEnabled: !!row.totp_enabled },
		mfaPending: !!row.mfa_pending,
		idHash
	};
}

export function deleteSession(token: string, db: DB = getDb()) {
	db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(sha256(token));
}

export function deleteSessionByHash(userId: number, idHash: string, db: DB = getDb()) {
	db.prepare('DELETE FROM sessions WHERE id_hash = ? AND user_id = ?').run(idHash, userId);
}

export function listSessions(userId: number, db: DB = getDb()) {
	return db
		.prepare(
			'SELECT id_hash, created_at, last_seen, user_agent, ip FROM sessions WHERE user_id = ? AND mfa_pending = 0 ORDER BY last_seen DESC'
		)
		.all(userId) as { id_hash: string; created_at: number; last_seen: number; user_agent: string | null; ip: string | null }[];
}

export function deleteOtherSessions(userId: number, keepHash: string, db: DB = getDb()) {
	db.prepare('DELETE FROM sessions WHERE user_id = ? AND id_hash != ?').run(userId, keepHash);
}

/* ---------- two-factor ---------- */

const makeTotp = (username: string, secret: string) =>
	new TOTP({ issuer: 'Hoard', label: username, algorithm: 'SHA1', digits: 6, period: 30, secret: Secret.fromBase32(secret) });

/** Starts enrollment: stores a fresh (not yet active) secret and returns the otpauth:// link. */
export function beginTotpEnrollment(userId: number, db: DB = getDb()): { secret: string; uri: string } {
	const row = getUserRow(userId, db)!;
	const secret = new Secret({ size: 20 }).base32;
	db.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 0 WHERE id = ?').run(secret, userId);
	return { secret, uri: makeTotp(row.username, secret).toString() };
}

/** Reads two-factor state from the database (locals can be stale right after an action changes it). */
export function totpEnabled(userId: number, db: DB = getDb()): boolean {
	return !!getUserRow(userId, db)?.totp_enabled;
}

export function pendingTotpUri(userId: number, db: DB = getDb()): { secret: string; uri: string } | null {
	const row = getUserRow(userId, db);
	if (!row?.totp_secret || row.totp_enabled) return null;
	return { secret: row.totp_secret, uri: makeTotp(row.username, row.totp_secret).toString() };
}

export function checkTotp(userId: number, code: string, db: DB = getDb(), timestamp = Date.now()): boolean {
	const row = getUserRow(userId, db);
	if (!row?.totp_secret) return false;
	const clean = code.replace(/\s/g, '');
	if (!/^\d{6}$/.test(clean)) return false;
	return makeTotp(row.username, row.totp_secret).validate({ token: clean, window: 1, timestamp }) !== null;
}

/** Turns two-factor on and returns ten one-time recovery codes (shown once). */
export async function finishTotpEnrollment(userId: number, db: DB = getDb()): Promise<string[]> {
	const codes = Array.from({ length: 10 }, () => crypto.randomBytes(5).toString('hex').toUpperCase().replace(/(.{5})/, '$1-'));
	const hashed = codes.map((c) => sha256(c.replace('-', '')));
	db.prepare('UPDATE users SET totp_enabled = 1, recovery_codes = ? WHERE id = ?').run(JSON.stringify(hashed), userId);
	return codes;
}

export function useRecoveryCode(userId: number, code: string, db: DB = getDb()): boolean {
	const row = getUserRow(userId, db);
	if (!row) return false;
	const list: string[] = JSON.parse(row.recovery_codes);
	const h = sha256(code.replace(/[\s-]/g, '').toUpperCase());
	const i = list.indexOf(h);
	if (i < 0) return false;
	list.splice(i, 1);
	db.prepare('UPDATE users SET recovery_codes = ? WHERE id = ?').run(JSON.stringify(list), userId);
	return true;
}

export function recoveryCodesLeft(userId: number, db: DB = getDb()): number {
	const row = getUserRow(userId, db);
	return row ? (JSON.parse(row.recovery_codes) as string[]).length : 0;
}

export function completeMfa(idHash: string, db: DB = getDb()) {
	const now = Date.now();
	db.prepare('UPDATE sessions SET mfa_pending = 0, last_seen = ?, expires_at = ? WHERE id_hash = ?').run(
		now,
		now + SESSION_MAX_MS,
		idHash
	);
}

/* ---------- first-run setup token ---------- */

let setupToken: string | null = null;
/** A one-time code printed to the container log, needed to create the account on first run. */
export function getSetupToken(): string {
	if (!setupToken) {
		setupToken = process.env.SETUP_TOKEN || crypto.randomBytes(9).toString('base64url');
	}
	return setupToken;
}

export function safeEqual(a: string, b: string): boolean {
	const ba = Buffer.from(a);
	const bb = Buffer.from(b);
	return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/* ---------- trusted devices ---------- */

export const TRUST_DAYS = 30;

/** Remembers this device for 30 days; returns the cookie token (only its hash is stored). */
export function trustDevice(userId: number, label: string, db: DB = getDb(), now = Date.now()): string {
	const token = crypto.randomBytes(32).toString('base64url');
	db.prepare('INSERT INTO trusted_devices (id_hash, user_id, label, created_at, last_used, expires_at) VALUES (?,?,?,?,?,?)').run(
		sha256(token),
		userId,
		label.slice(0, 200),
		now,
		now,
		now + TRUST_DAYS * 86400_000
	);
	return token;
}

/** True if the token is a live trusted device for this user. Using it doesn't extend it: trust always ends after 30 days. */
export function isTrustedDevice(userId: number, token: string | undefined, db: DB = getDb(), now = Date.now()): boolean {
	if (!token) return false;
	const h = sha256(token);
	const row = db.prepare('SELECT user_id, expires_at FROM trusted_devices WHERE id_hash = ?').get(h) as { user_id: number; expires_at: number } | undefined;
	if (!row || row.user_id !== userId) return false;
	if (now > row.expires_at) {
		db.prepare('DELETE FROM trusted_devices WHERE id_hash = ?').run(h);
		return false;
	}
	db.prepare('UPDATE trusted_devices SET last_used = ? WHERE id_hash = ?').run(now, h);
	return true;
}

export function listTrustedDevices(userId: number, db: DB = getDb(), now = Date.now()) {
	db.prepare('DELETE FROM trusted_devices WHERE expires_at < ?').run(now);
	return db.prepare('SELECT id_hash, label, created_at, last_used, expires_at FROM trusted_devices WHERE user_id = ? ORDER BY last_used DESC').all(userId) as {
		id_hash: string;
		label: string;
		created_at: number;
		last_used: number;
		expires_at: number;
	}[];
}

export const trustedHash = (token: string | undefined) => (token ? sha256(token) : null);

export function forgetDevice(userId: number, idHash: string, db: DB = getDb()) {
	db.prepare('DELETE FROM trusted_devices WHERE user_id = ? AND id_hash = ?').run(userId, idHash);
}

export function forgetAllDevices(userId: number, db: DB = getDb()) {
	db.prepare('DELETE FROM trusted_devices WHERE user_id = ?').run(userId);
}
