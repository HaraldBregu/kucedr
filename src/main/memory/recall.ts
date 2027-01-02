import { dated } from './dated';
import { generic } from './generic';
import { privateContent } from './private';
import { related } from './related';
import { sameWord } from './word';

// search: only what matches the query, with dates, instead of a start for a conversation.
export function recall(markdown: string, query: string, search = false): string {
	const terms = [...new Set(query.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])]
		.filter((term) => !generic.has(term))
		.map(related);
	let section = '';
	const records = markdown.split('\n').flatMap((source, index) => {
		const heading = source.match(/^#{1,6}\s+(.+?)\s*$/);
		if (heading) {
			section = heading[1].toLocaleLowerCase();
			return [];
		}
		if (!/^\s*[-*]\s+\S/.test(source)) return [];
		const line = source
			.replace(/ <!-- kucedr:(?:fact|summary|source|created|retired|reason):[^ ]* -->/g, '')
			.trim();
		if (!line || privateContent(line) || source.includes('<!-- kucedr:retired:')) return [];
		const normalized = line
			.replace(/^\s*[-*]\s+/, '')
			.toLocaleLowerCase()
			.replace(/\s+/g, ' ');
		const core = !search && /\b(profile|preference|preferences|profilo|preferenze)\b/.test(section);
		const words = normalized.match(/[\p{L}\p{N}]+/gu) ?? [];
		const score = terms.reduce(
			(total, group) =>
				total + (group.some((term) => words.some((word) => sameWord(term, word))) ? 1 : 0),
			0
		);
		const created = source.match(/kucedr:created:(\S+)/)?.[1] ?? '';
		return [{ line, normalized, index, core, score, created }];
	});
	const unique = <T extends { normalized: string }>(items: T[]): T[] => {
		const seen = new Set<string>();
		return items.filter((item) => {
			if (seen.has(item.normalized)) return false;
			seen.add(item.normalized);
			return true;
		});
	};
	const core = unique(records.filter((record) => record.core)).slice(0, 6);
	const coreKeys = new Set(core.map((record) => record.normalized));
	const relevant = unique(
		records
			.filter((record) => !coreKeys.has(record.normalized) && record.score > 0)
			.sort(
				(left, right) =>
					right.score - left.score ||
					right.created.localeCompare(left.created) ||
					left.index - right.index
			)
	).slice(0, 12 - core.length);
	const text = [...core, ...relevant]
		.map(({ line, created }) => (search ? dated(line, created) : line))
		.join('\n');
	return text.slice(0, search && text.length > 4000 ? text.lastIndexOf('\n', 4000) : 4000);
}
