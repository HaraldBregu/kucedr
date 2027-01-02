import { setTimeout as wait } from 'node:timers/promises';
import { retryAfterMs } from '../../../agent/runner/run_retry_after';

const TRANSIENT_STATUSES = [429, 500, 502, 503, 504];
const MAX_RETRIES = 3;

export async function fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
	const signal = init.signal ?? undefined;
	for (let attempt = 0; ; attempt += 1) {
		const response = await fetch(url, init);
		if (!TRANSIENT_STATUSES.includes(response.status) || attempt >= MAX_RETRIES) return response;
		await response.body?.cancel();
		await wait(retryAfterMs(response) ?? 1_000 * 2 ** attempt, undefined, { signal }).catch(() =>
			signal?.throwIfAborted()
		);
	}
}
