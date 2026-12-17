// Account recovery for when you've lost both your authenticator and your recovery codes,
// or forgotten your password. Run it on the server, inside the container:
//
//   docker exec -it hoard node scripts/reset-account.mjs            (turn off two-factor)
//   docker exec -it hoard node scripts/reset-account.mjs --password (also set a new password)
//
// It signs out every device. Two-factor must be set up again at the next sign-in.
import Database from 'better-sqlite3';
import { hash } from '@node-rs/argon2';
import path from 'node:path';
import readline from 'node:readline';

const file = path.join(process.env.DATA_DIR ?? './data', 'hoard.db');
const db = new Database(file);
const user = db.prepare('SELECT id, username FROM users ORDER BY id LIMIT 1').get();
if (!user) {
	console.log('No account yet. Open /setup instead.');
	process.exit(0);
}

let newHash = null;
if (process.argv.includes('--password')) {
	const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
	const ask = (q) => new Promise((r) => rl.question(q, r));
	const pw = await ask(`New password for ${user.username} (12+ characters): `);
	const again = await ask('Again: ');
	rl.close();
	if (pw !== again) throw new Error("The passwords don't match. Nothing changed.");
	if (pw.length < 12 || pw.length > 256) throw new Error('Use 12 to 256 characters. Nothing changed.');
	newHash = await hash(pw, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

db.transaction(() => {
	db.prepare("UPDATE users SET totp_secret = NULL, totp_enabled = 0, recovery_codes = '[]' WHERE id = ?").run(user.id);
	if (newHash) db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);
	db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
	db.prepare('DELETE FROM login_attempts').run();
	try {
		db.prepare('DELETE FROM trusted_devices WHERE user_id = ?').run(user.id);
	} catch {
		// Older database without trusted devices.
	}
})();
console.log(`Done. ${user.username} is signed out everywhere, no device is trusted any more,${newHash ? ' and has a new password' : ''}. Sign in, then set up two-factor again.`);
