import type { StoredEntry } from './types';

// The given records with the retired ones they replaced or were merged from, and what those replaced in turn: they say much the same.
export function withReplaced(entries: readonly StoredEntry[], chosen: readonly StoredEntry[]): StoredEntry[] {
	const all = new Set(chosen);
	for (const { id, section } of all)
		for (const entry of entries)
			if (entry.retiredAt && entry.reason === `superseded:${id}` && entry.section?.toLowerCase() === section?.toLowerCase()) all.add(entry);
	return [...all];
}
