import { literal } from './literal';
import { whole } from './whole';

const LONG = 1_000;
const MAX_PATTERN = 500_000;

export interface Swap {
	kind: string;
	by: string;
}

export function swap(values: ReadonlyMap<string, Swap>): (text: string) => string {
	const sorted = [...values]
		.map(([value, { kind, by }]) => ({ value, term: kind === 'TERM', by }))
		.sort((a, b) => b.value.length - a.value.length || Number(a.term) - Number(b.term));
	const long = sorted.filter(({ value }) => value.length > LONG);
	const chunks: Array<Array<{ term: boolean; forms: string[] }>> = [];
	let size = 0;
	for (const { value, term } of sorted.slice(long.length)) {
		if (!chunks.length || size > MAX_PATTERN) {
			chunks.push([]);
			size = 0;
		}
		const groups = chunks[chunks.length - 1];
		if (groups.at(-1)?.term !== term) groups.push({ term, forms: [] });
		groups[groups.length - 1].forms.push(literal(value));
		size += value.length;
	}
	const patterns = chunks.map(
		(groups) =>
			new RegExp(
				groups.map(({ term, forms }) => (term ? whole(forms.join('|')) : forms.join('|'))).join('|'),
				'gu'
			)
	);
	return (text) =>
		patterns.reduce(
			(result, pattern) => result.replace(pattern, (value) => values.get(value)?.by ?? value),
			long.reduce((result, { value, by }) => result.split(value).join(by), text)
		);
}
