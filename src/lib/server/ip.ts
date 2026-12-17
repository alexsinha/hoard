import { env } from '$env/dynamic/private';
import { isIP } from 'node:net';

/**
 * The visitor's real IP, used for sign-in lockouts and the device list.
 * Behind Cloudflare and SWAG the socket address is always SWAG, so the first usable header wins:
 * CF-Connecting-IP (Cloudflare), then X-Real-IP (SWAG), then the socket address. Unlike adapter-node's
 * ADDRESS_HEADER, a missing header doesn't break sign-in when you open Hoard directly on your LAN.
 */
export function clientIp(request: Request, fallback: () => string): string {
	const names = (env.IP_HEADERS ?? 'cf-connecting-ip,x-real-ip').split(',').map((h) => h.trim()).filter(Boolean);
	for (const n of names) {
		const v = request.headers.get(n)?.split(',')[0].trim();
		if (v && isIP(v)) return v;
	}
	try {
		return fallback();
	} catch {
		return 'unknown';
	}
}
