import { describe, expect, it, beforeEach } from 'vitest';
import { TOTP, Secret } from 'otpauth';
import { openDb, type DB } from '../db';
import {
	beginTotpEnrollment,
	checkCredentials,
	checkTotp,
	createSession,
	createUser,
	finishTotpEnrollment,
	isLocked,
	lockScopes,
	passwordProblem,
	recordFailure,
	useRecoveryCode,
	validateSession,
	completeMfa,
	MAX_FAILS_PER_USER,
	SESSION_IDLE_MS
} from '../auth';

let db: DB;
beforeEach(() => {
	db = openDb(':memory:');
});

const codeFor = (secret: string, t = Date.now()) =>
	new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30, algorithm: 'SHA1' }).generate({ timestamp: t });

describe('passwords', () => {
	it('rejects short passwords', () => {
		expect(passwordProblem('short')).toMatch(/12/);
		expect(passwordProblem('long enough password')).toBeNull();
	});

	it('accepts the right password only, and never stores it in plain text', async () => {
		await createUser('alex', 'correct horse battery', db);
		expect(await checkCredentials('alex', 'correct horse battery', db)).toMatchObject({ username: 'alex' });
		expect(await checkCredentials('ALEX', 'correct horse battery', db)).not.toBeNull(); // usernames ignore case
		expect(await checkCredentials('alex', 'wrong password here', db)).toBeNull();
		expect(await checkCredentials('nobody', 'correct horse battery', db)).toBeNull();
		const row = db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
		expect(row.password_hash).toMatch(/^\$argon2id\$/);
	});
});

describe('lockout', () => {
	it('locks a username after 5 failures in 15 minutes, then frees it', () => {
		const scopes = lockScopes('alex', '1.2.3.4');
		const t0 = 1_000_000_000_000;
		for (let i = 0; i < MAX_FAILS_PER_USER; i++) recordFailure(scopes, db, t0);
		expect(isLocked(scopes, db, t0 + 1000)).toBe(true);
		// a different IP still can't try that username
		expect(isLocked(lockScopes('alex', '5.6.7.8'), db, t0 + 1000)).toBe(true);
		expect(isLocked(scopes, db, t0 + 16 * 60 * 1000)).toBe(false);
	});
});

describe('sessions', () => {
	it('stores only a hash of the token and expires idle sessions', async () => {
		const u = await createUser('alex', 'correct horse battery', db);
		const token = createSession(u.id, { mfaPending: false }, db);
		const stored = db.prepare('SELECT id_hash FROM sessions').get() as { id_hash: string };
		expect(stored.id_hash).not.toBe(token);
		expect(validateSession(token, db)?.user.username).toBe('alex');
		expect(validateSession(token, db, Date.now() + SESSION_IDLE_MS + 120_000)).toBeNull();
		expect(validateSession('made-up-token', db)).toBeNull();
	});

	it('keeps a session limited until the two-factor code is entered', async () => {
		const u = await createUser('alex', 'correct horse battery', db);
		const token = createSession(u.id, { mfaPending: true }, db);
		const s = validateSession(token, db)!;
		expect(s.mfaPending).toBe(true);
		completeMfa(s.idHash, db);
		expect(validateSession(token, db)!.mfaPending).toBe(false);
	});
});

describe('two-factor', () => {
	it('accepts the current code and rejects others', async () => {
		const u = await createUser('alex', 'correct horse battery', db);
		const { secret, uri } = beginTotpEnrollment(u.id, db);
		expect(uri).toMatch(/^otpauth:\/\/totp\/Hoard:alex\?/);
		expect(checkTotp(u.id, codeFor(secret), db)).toBe(true);
		expect(checkTotp(u.id, '000000', db) && codeFor(secret) !== '000000').toBe(false);
		expect(checkTotp(u.id, codeFor(secret, Date.now() - 10 * 60 * 1000), db)).toBe(false);
		expect(checkTotp(u.id, 'abc', db)).toBe(false);
	});

	it('recovery codes work exactly once', async () => {
		const u = await createUser('alex', 'correct horse battery', db);
		beginTotpEnrollment(u.id, db);
		const codes = await finishTotpEnrollment(u.id, db);
		expect(codes).toHaveLength(10);
		expect(useRecoveryCode(u.id, codes[0].toLowerCase(), db)).toBe(true);
		expect(useRecoveryCode(u.id, codes[0], db)).toBe(false);
		expect(useRecoveryCode(u.id, 'XXXXX-XXXXX', db)).toBe(false);
	});
});
