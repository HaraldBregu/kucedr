import { appendMemory } from './append';
import { parseMemories } from './parse';
import { privateContent } from './private';
import type { MemoryChanges } from './types';

export function applyChanges(
	markdown: string,
	changes: MemoryChanges,
	suppressed: readonly string[]
): string {
	const removed = new Set(changes.remove);
	const lines = new Set(
		parseMemories(markdown)
			.filter((entry) => removed.has(entry.id))
			.map((entry) => entry.lineIndex)
	);
	let next = markdown
		.split('\n')
		.filter((_line, index) => !lines.has(index))
		.join('\n');
	for (const { section, text } of changes.add) {
		const entry = parseMemories(`- ${text.trim().replace(/\s+/gu, ' ')}`)[0];
		if (
			!entry ||
			privateContent(entry.fact) ||
			suppressed.includes(entry.id) ||
			parseMemories(next).some((item) => item.id === entry.id)
		)
			continue;
		next = appendMemory(next, entry.fact, section.trim());
	}
	return next;
}
