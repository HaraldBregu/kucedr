import { net } from 'electron';

const CHECK_MS = 30_000;
// The starts that wait, by key; one no longer wanted is deleted here.
export const held = new Map<string, () => void>();
let timer: NodeJS.Timeout | undefined;

// ponytail: held starts live in memory, so quitting while the network is down drops them; a schedule's is caught up at the next start.
export function hold(key: string, start: () => void): void {
	held.set(key, start);
	timer ??= setInterval(() => {
		if (!net.isOnline()) return;
		clearInterval(timer);
		timer = undefined;
		const starts = [...held.values()];
		held.clear();
		for (const run of starts) run();
	}, CHECK_MS);
	timer.unref();
}
