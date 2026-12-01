import type { LlmStreamRequest } from '../models/adapters/llm/llm_types';
import { find } from './find';
import { map } from './map';

// Swaps every secret in the request for a placeholder such as [SECRET_1] and returns the
// placeholders with their values. Numbers follow the order of first appearance, so an
// append-only chat keeps the same placeholder for a value from turn to turn.
// ponytail: the map lives for one request only; a compacted chat can renumber its placeholders.
export function mask(request: LlmStreamRequest): { request: LlmStreamRequest; values: Map<string, string> } {
	const found = new Set<string>();
	map(request, (text) => {
		for (const value of find(text)) found.add(value);
		return text;
	});
	const values = new Map<string, string>();
	if (!found.size) return { request, values };
	const placeholders = new Map([...found].map((value, index) => [value, `[SECRET_${index + 1}]`]));
	for (const [value, placeholder] of placeholders) values.set(placeholder, value);
	const longest = [...placeholders].sort(([a], [b]) => b.length - a.length);
	return {
		request: map(request, (text) =>
			longest.reduce((result, [value, placeholder]) => result.split(value).join(placeholder), text)
		),
		values,
	};
}
