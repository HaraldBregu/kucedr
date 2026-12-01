import type { HiddenValue } from '../../shared/mask';
import { find } from './find';
import { getMask } from './settings';

// The values in a chat message that the model sees as placeholders under the current settings,
// once each, for the mark in chat.
export function hidden(text: string): HiddenValue[] {
	if (typeof text !== 'string') throw new Error('Invalid text.');
	const values = new Map<string, string>();
	for (const [kind, value] of find(text, getMask())) if (!values.has(value)) values.set(value, kind);
	return [...values].map(([value, kind]) => ({ kind, value }));
}
