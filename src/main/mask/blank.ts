import { find } from './find';
import { getMask } from './settings';

// Replaces each sensitive value with its kind alone, such as [EMAIL], for text that is turned into
// a vector: nothing comes back to swap, and the same kind reads the same in a document and in a
// search for it.
export function blank(text: string): string {
	const kinds = new Map<string, string>();
	for (const [kind, value] of find(text, getMask())) if (!kinds.has(value)) kinds.set(value, kind);
	return [...kinds]
		.sort(([a], [b]) => b.length - a.length)
		.reduce((result, [value, kind]) => result.split(value).join(`[${kind}]`), text);
}
