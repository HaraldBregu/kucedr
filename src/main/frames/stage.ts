import { randomUUID } from 'node:crypto';

// ponytail: the last 200 rendered documents stay in memory; a frame rendered before that renders again.
const LIMIT = 200;
export const frameDocuments = new Map<string, string>();

/** Keeps a rendered script document and returns the address its frame loads it from. */
export function stageFrame(html: string): string {
	if (typeof html !== 'string' || html.length > 5_000_000) throw new Error('Invalid frame document.');
	const id = randomUUID();
	frameDocuments.set(id, html);
	for (const old of frameDocuments.keys()) {
		if (frameDocuments.size <= LIMIT) break;
		frameDocuments.delete(old);
	}
	return `kucedr-script://frame/${id}`;
}
