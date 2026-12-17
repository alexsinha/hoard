import type { User } from '$lib/server/auth';

declare global {
	namespace App {
		interface Locals {
			user: User | null;
			sessionId: string | null;
			/** true while a password was accepted but the two-factor code is still owed */
			mfaPending: boolean;
		}
	}
}

export {};
