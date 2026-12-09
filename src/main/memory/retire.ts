import { parseMemories } from './parse';

const kept = / <!-- kucedr:(?:source|created):[^ ]* -->/g;

export function retireMemories(
	markdown: string,
	reasons: ReadonlyMap<string, string>,
	date = new Date()
): string {
	const lines = markdown.split('\n');
	for (const entry of parseMemories(markdown)) {
		const reason = reasons.get(entry.id);
		if (!reason || entry.retiredAt) continue;
		const line = lines[entry.lineIndex];
		lines[entry.lineIndex] =
			`${line.replace(kept, '')} <!-- kucedr:retired:${date.toISOString()} --> <!-- kucedr:reason:${reason} -->${(line.match(kept) ?? []).join('')}`;
	}
	return lines.join('\n');
}
