import { describe, expect, it } from 'vitest';
import { clientIp } from '../ip';

const req = (h: Record<string, string>) => new Request('http://x/', { headers: h });

describe('client IP', () => {
	it('prefers Cloudflare, then SWAG, then the socket', () => {
		expect(clientIp(req({ 'cf-connecting-ip': '203.0.113.9', 'x-real-ip': '172.18.0.2' }), () => '172.18.0.2')).toBe('203.0.113.9');
		expect(clientIp(req({ 'x-real-ip': '192.168.1.20' }), () => '172.18.0.2')).toBe('192.168.1.20');
		expect(clientIp(req({}), () => '192.168.1.30')).toBe('192.168.1.30');
	});
	it('ignores junk in headers', () => {
		expect(clientIp(req({ 'cf-connecting-ip': 'not-an-ip' }), () => '10.0.0.1')).toBe('10.0.0.1');
	});
});
