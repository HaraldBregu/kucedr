import { promptMemory } from '../../memory/prompt';
import { unlogged } from '../../memory/unlogged';

// The memory a chat was given and keeps, so its system prompt stays the same and the provider's cache of the chat holds.
export interface HeldMemory {
	readonly text: string;
	readonly at: Date;
	readonly model: string;
	usedAt: number;
}

// By then most providers have dropped the chat from their cache, so a new copy costs nothing more.
const CACHE_MS = 30 * 60_000;
const markers = / <!-- kucedr:[^>]* -->/g;

// The copy the chat holds, or a new one when the cache is gone or something in it was forgotten, edited or replaced.
export function heldMemory(
	chats: Map<string, HeldMemory>,
	sessionId: string,
	stored: string,
	model: string
): HeldMemory {
	const now = Date.now();
	const held = chats.get(sessionId);
	if (held?.text && held.model === model && now - held.usedAt < CACHE_MS) {
		const live = new Set(
			stored
				.split('\n')
				.filter((line) => !line.includes('<!-- kucedr:retired:'))
				.map((line) => line.replace(markers, '').trim())
		);
		if (held.text.split('\n').every((line) => live.has(line.replace(/ \(saved \d{4}-\d{2}-\d{2}\)$/, '').trim())))
			return held;
	}
	const taken = { text: promptMemory(unlogged(stored, sessionId), ''), at: new Date(now), model, usedAt: now };
	chats.set(sessionId, taken);
	return taken;
}
