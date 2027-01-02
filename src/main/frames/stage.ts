import { createHash } from 'node:crypto';

// ponytail: the last rendered documents stay in memory, about 50 charts; a frame rendered before that renders again.
const LIMIT = 40_000_000;
export const frameDocuments = new Map<string, string>();

/** Keeps a rendered script document and returns the address its frame loads it from. */
export function stageFrame(html: string): string {
	if (typeof html !== 'string' || html.length > 5_000_000) throw new Error('Invalid frame document.');
	const id = createHash('sha256').update(html).digest('hex');
	frameDocuments.delete(id);
	frameDocuments.set(id, html);
	let size = 0;
	for (const [key, document] of [...frameDocuments].reverse()) {
		size += document.length;
		if (size > LIMIT) frameDocuments.delete(key);
	}
	return `kucedr-script://frame/${id}`;
}
