import { find } from './find';
import { getMask } from './settings';
import { swap, type Swap } from './swap';

// Replaces each sensitive value with its kind alone, such as [EMAIL], for text that is turned into
// a vector: nothing comes back to swap, and the same kind reads the same in a document and in a
// search for it.
export function blank(text: string): string {
	const found = new Map<string, Swap>();
	for (const [kind, value] of find(text, getMask()))
		if (!found.has(value)) found.set(value, { kind, by: `[${kind}]` });
	return swap(found)(text);
}
