import type { LlmStreamRequest } from '../models/adapters/llm/llm_types';
import { find } from './find';
import { map } from './map';
import { getMask } from './settings';

// Swaps every sensitive value in the request for a typed placeholder such as [SECRET_1] or
// [EMAIL_2] and returns the placeholders with their values. Numbers follow the order of first
// appearance, so an append-only chat keeps the same placeholder for a value from turn to turn.
// ponytail: the map lives for one request only; a compacted chat can renumber its placeholders.
// Values are swapped longest first across the whole text, so two values that overlap ("anna
// rossi@x.it" with the term "Anna Rossi") leave part of one visible; swap by match position if
// that matters.
export function mask(request: LlmStreamRequest): { request: LlmStreamRequest; values: Map<string, string> } {
	const settings = getMask();
	const found = new Map<string, string>();
	map(request, (text) => {
		for (const [kind, value] of find(text, settings)) if (!found.has(value)) found.set(value, kind);
		return text;
	});
	const values = new Map<string, string>();
	if (!found.size) return { request, values };
	const counts = new Map<string, number>();
	const placeholders = new Map(
		[...found].map(([value, kind]) => {
			counts.set(kind, (counts.get(kind) ?? 0) + 1);
			return [value, `[${kind}_${counts.get(kind)}]`];
		})
	);
	for (const [value, placeholder] of placeholders) values.set(placeholder, value);
	const longest = [...placeholders].sort(([a], [b]) => b.length - a.length);
	return {
		request: map(request, (text) =>
			longest.reduce((result, [value, placeholder]) => result.split(value).join(placeholder), text)
		),
		values,
	};
}
