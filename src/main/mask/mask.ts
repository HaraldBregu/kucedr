import type { LlmStreamRequest } from '../models/adapters/llm/llm_types';
import { map } from './map';
import { session } from './session';

// Swaps every sensitive value in the request for a typed placeholder such as [SECRET_1] or
// [EMAIL_2] and returns the placeholders with their values. Every text is read first, so a value
// found in one text is hidden in all of them. Numbers follow the order of first appearance, so an
// append-only chat keeps the same placeholder for a value from turn to turn.
// ponytail: the map lives for one request only; a compacted chat can renumber its placeholders.
// Values are swapped longest first across the whole text, so two values that overlap ("anna
// rossi@x.it" with the term "Anna Rossi") leave part of one visible; swap by match position if
// that matters.
export function mask(request: LlmStreamRequest): { request: LlmStreamRequest; values: Map<string, string> } {
	const masker = session();
	map(request, masker.hide);
	if (!masker.values.size) return { request, values: masker.values };
	return { request: map(request, masker.hide), values: masker.values };
}
