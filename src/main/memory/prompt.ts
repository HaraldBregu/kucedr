import { rankTools } from '../agent/runner/rank';
import { dated } from './dated';
import { generic } from './generic';
import { privateContent } from './private';

const MAX_CHARS = 6000;
// Who the user is and how they want things goes in first, then what they asked to remember, then the newest of the rest.
const FIRST = [/^(?:remembered|ricordat[io])$/i, /^(?:preferences?|preferenz[ae])$/i, /^(?:profile|profilo)$/i];
const markers = / <!-- kucedr:(?:fact|summary|source|created|retired|reason):[^ ]* -->/g;

export function promptMemory(markdown: string, query: string): string {
	const durable: { text: string; group: number; bullet: boolean; rank: string }[] = [];
	let group = -1;
	let tier = 0;
	const summaries: string[] = [];
	let summaryLevel = 0;
	let record = -1;
	for (const line of markdown.split('\n')) {
		const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
		if (heading) {
			if (summaryLevel && heading[1].length <= summaryLevel) summaryLevel = 0;
			if (
				/^(?:summar(?:y|ies)|conversation summar(?:y|ies)|riassunt[io]|riepilog(?:o|hi))$/i.test(
					heading[2]
				)
			)
				summaryLevel = heading[1].length;
			record = -1;
			group = durable.length;
			tier = FIRST.findIndex((section) => section.test(heading[2])) + 1;
		}
		if (heading && summaryLevel) continue;
		if (summaryLevel || /<!-- kucedr:summary:/.test(line)) {
			const clean = line.replace(markers, '').trim();
			if (!clean) {
				record = -1;
			} else if (record < 0 || /^[-*+]\s|^\d+[.)]\s/.test(clean)) {
				record = summaries.push(clean) - 1;
			} else {
				summaries[record] += '\n' + clean;
			}
		} else if (!privateContent(line) && !line.includes('<!-- kucedr:retired:')) {
			const bullet = !heading && /^\s*[-*+]\s/.test(line);
			const created = line.match(/kucedr:created:(\S+)/)?.[1];
			const text = line.replace(markers, '');
			durable.push({
				text: bullet ? dated(text, created) : text,
				group: heading ? durable.length : group,
				bullet,
				rank: `${tier}${created ?? ''}`,
			});
		}
	}
	let size = 0;
	const kept = new Set(
		durable
			.map((item, index) => ({ item, index }))
			.filter(({ item }) => item.bullet)
			.sort(
				(left, right) => right.item.rank.localeCompare(left.item.rank) || left.index - right.index
			)
			.filter(({ item }) => {
				if (size + item.text.length > MAX_CHARS) return false;
				size += item.text.length;
				return true;
			})
			.map(({ index }) => index)
	);
	const listed = new Set(durable.filter((item) => item.bullet).map((item) => item.group));
	const shown = new Set([...kept].map((index) => durable[index].group));
	const lines = durable.filter((item, index) =>
		item.bullet ? kept.has(index) : item.group !== index || !listed.has(index) || shown.has(index)
	);
	const terms = (query.toLocaleLowerCase().match(/[\p{L}\p{N}_-]+/gu) ?? [])
		.filter((word) => word.length >= 3 && !generic.has(word))
		.join(' ');
	const relevant = rankTools(
		terms,
		[...new Set(summaries)]
			.filter((entry) => !privateContent(entry))
			.map((entry) => ({ text: entry, value: entry }))
	)
		.slice(0, 12)
		.join('\n')
		.slice(0, 4000);
	return [
		lines.some((item) => !/^(?:#{1,6}\s.*)?$/.test(item.text.trim())) &&
			lines
				.map((item) => item.text)
				.join('\n')
				.trimEnd(),
		relevant && '## Summaries\n' + relevant,
	]
		.filter(Boolean)
		.join('\n\n');
}
