import type { BrowserVisit } from '../../../../../shared/browser_import';

export function frequent(visits: readonly BrowserVisit[], count: number): BrowserVisit[] {
	const best = new Map<string, BrowserVisit>();
	for (const visit of visits) {
		if (!URL.canParse(visit.url)) continue;
		const { host } = new URL(visit.url);
		if (visit.visits > (best.get(host)?.visits ?? 0)) best.set(host, visit);
	}
	return [...best.values()].sort((a, b) => b.visits - a.visits).slice(0, count);
}
