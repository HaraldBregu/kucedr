import type { StoredEntry } from './types';

const statement = /^(?:(.+?) )?(is based in|is|are|lives in|works at|works as) (.+?)[.!?]*$/i;

export function conflictingMemories(entries: readonly StoredEntry[]): Map<string, string> {
	const found = new Map<string, string>();
	const seen = new Map<string, { entry: StoredEntry; value: string }>();
	for (const entry of entries) {
		const match = entry.retiredAt ? null : entry.fact.match(statement);
		if (!match) continue;
		const key = `${entry.section ?? ''}|${match[1] ?? ''}|${match[2]}`.toLowerCase();
		const value = match[3].toLowerCase();
		const other = seen.get(key);
		if (!other) seen.set(key, { entry, value });
		else if (other.value !== value) {
			found.set(entry.id, other.entry.fact);
			found.set(other.entry.id, entry.fact);
		}
	}
	return found;
}
