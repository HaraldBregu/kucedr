import { AUTH_CALLBACK_URL } from '../../shared/schemes';
import { loopback } from '../privacy/loopback';

export interface CloudConfig {
	url: string;
	publishableKey: string;
	redirectUrl: string;
}

export function loadCloudConfig(): CloudConfig | null {
	const url = process.env.SUPABASE_URL?.trim();
	const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
	if (!url || !publishableKey) return null;
	try {
		let validKey =
			publishableKey.startsWith('sb_publishable_') &&
			publishableKey.length > 'sb_publishable_'.length;
		if (!validKey) {
			const parts = publishableKey.split('.');
			if (parts.length === 3 && parts[1]) {
				const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as unknown;
				validKey =
					typeof payload === 'object' &&
					payload !== null &&
					'role' in payload &&
					payload.role === 'anon';
			}
		}
		if (!validKey) return null;
		const parsed = new URL(url);
		if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback(parsed.hostname))) return null;
		if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
			return null;
		}
		return {
			url: parsed.origin,
			publishableKey,
			redirectUrl: AUTH_CALLBACK_URL,
		};
	} catch {
		return null;
	}
}
