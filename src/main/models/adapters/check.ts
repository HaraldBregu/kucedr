import { setTimeout as delay } from 'node:timers/promises';

const RETRIES = 60;
const RETRY_INTERVAL_MS = 5_000;

// Asks how ordered media is coming along, or for the finished file. It is paid for already, so while the connection or the
// provider fails for a moment it is asked again, for up to five minutes. Never for the order itself, which would be placed twice.
export async function check(url: string, init: RequestInit): Promise<Response> {
	for (let left = RETRIES; ; left -= 1) {
		try {
			const response = await fetch(url, init);
			const passing = response.status === 408 || response.status === 429 || response.status >= 500;
			if (!left || !passing) return response;
			await response.body?.cancel().catch(() => undefined);
		} catch (error) {
			if (!left || !(error instanceof TypeError && error.message === 'fetch failed')) throw error;
		}
		await delay(RETRY_INTERVAL_MS, undefined, { signal: init.signal ?? undefined });
	}
}
