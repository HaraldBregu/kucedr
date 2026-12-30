import { appendMemory } from './append';
import { parseMemories } from './parse';
import { privateContent } from './private';
import { withReplaced } from './replaced';
import { retireMemories } from './retire';
import type { MemoryChanges } from './types';

const summary = /summar|riassun|riepilog/i;

export function applyChanges(
	markdown: string,
	changes: MemoryChanges,
	suppressed: readonly string[]
): { markdown: string; suppressed: string[]; deleted: string[] } {
	const removed = new Set(changes.remove);
	const entries = parseMemories(markdown);
	const lines = new Set(
		entries.filter((entry) => removed.has(entry.id)).map((entry) => entry.lineIndex)
	);
	const seen = new Set(
		entries
			.filter((entry) => !entry.retiredAt && !lines.has(entry.lineIndex))
			.map((entry) => entry.id)
	);
	const added: { id: string; fact: string; section: string }[] = [];
	for (const { section, text } of changes.add) {
		const entry = parseMemories(`- ${text.trim().replace(/\s+/gu, ' ')}`)[0];
		if (!entry || privateContent(entry.fact) || suppressed.includes(entry.id) || seen.has(entry.id))
			continue;
		seen.add(entry.id);
		added.push({ id: entry.id, fact: entry.fact, section: section.trim() });
	}
	const addedIds = new Set(added.map((entry) => entry.id));
	const dropped = entries.filter((entry) => removed.has(entry.id) && !addedIds.has(entry.id));
	const retired = new Map(
		dropped
			.filter((entry) => added.length && !entry.retiredAt && !summary.test(entry.section ?? ''))
			.map((entry) => [
				entry.id,
				`superseded:${(added.find((item) => item.section.toLowerCase() === entry.section?.toLowerCase()) ?? added[0]).id}`,
			])
	);
	const deleted = withReplaced(entries, dropped.filter((entry) => !retired.has(entry.id))).filter(
		(entry) => !addedIds.has(entry.id)
	);
	let next = retireMemories(markdown, retired);
	const gone = new Set(
		[...entries.filter((entry) => addedIds.has(entry.id) && entry.retiredAt), ...deleted].map(
			(entry) => entry.lineIndex
		)
	);
	next = next
		.split('\n')
		.filter((_line, index) => !gone.has(index))
		.join('\n');
	for (const { id, fact, section } of added)
		if (!parseMemories(next).some((item) => item.id === id))
			next = appendMemory(next, fact, section);
	return {
		markdown: next,
		suppressed: deleted.filter((entry) => removed.has(entry.id)).map((entry) => entry.id),
		deleted: deleted.map((entry) => entry.id),
	};
}
