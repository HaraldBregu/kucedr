import { heldMemory, type HeldMemory } from '../../../../../src/main/agent/runner/run_held_memory';
import { newerMemory } from '../../../../../src/main/agent/runner/run_newer_memory';

const CHAT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const fact = (text: string, { at = '2026-12-01T08:00:00.000Z', source = OTHER, retired = false } = {}): string =>
	`- ${text}${retired ? ' <!-- kucedr:retired:2026-12-02T00:00:00.000Z --> <!-- kucedr:reason:replaced -->' : ''} <!-- kucedr:source:${source} --> <!-- kucedr:created:${at} -->`;
const memory = (...lines: string[]): string => ['# Memory', '', '## Preferences', ...lines].join('\n');

describe('the memory a chat keeps', () => {
	let chats: Map<string, HeldMemory>;
	const take = (stored: string, model = 'gpt-5'): HeldMemory => heldMemory(chats, CHAT, stored, model);

	beforeEach(() => {
		chats = new Map();
		jest.useFakeTimers({ now: Date.parse('2026-12-05T09:00:00.000Z') });
	});
	afterEach(() => jest.useRealTimers());

	it('stays word for word while facts are added, so the provider keeps the chat in its cache', () => {
		const held = take(memory(fact('Likes tea')));
		expect(held.text).toContain('Likes tea');
		expect(take(memory(fact('Likes tea'), fact('Lives in Bozen')))).toBe(held);
	});

	it.each([
		['forgotten', memory(fact('Lives in Bozen'))],
		['changed', memory(fact('Likes coffee'))],
		['replaced by another', memory(fact('Likes tea', { retired: true }), fact('Likes coffee'))],
	])('is read again once something in it was %s', (_name, stored) => {
		take(memory(fact('Likes tea')));
		expect(take(stored).text).not.toContain('Likes tea');
	});

	it('is read again for another model, and once the cache of the provider is gone', () => {
		const added = memory(fact('Likes tea'), fact('Lives in Bozen'));
		take(memory(fact('Likes tea')));
		expect(take(added, 'claude-opus').text).toContain('Lives in Bozen');
		chats.clear();
		take(memory(fact('Likes tea')));
		jest.advanceTimersByTime(31 * 60_000);
		expect(take(added).text).toContain('Lives in Bozen');
	});
});

describe('the note on newer memory', () => {
	const read = new Date('2026-12-05T09:00:00.000Z');

	it('comes once another chat saved something later, with the time', () => {
		expect(newerMemory(memory(fact('Likes tea')), read, CHAT)).toBe('');
		expect(newerMemory(memory(fact('Likes tea'), fact('Moved to Rome', { at: '2026-12-05T10:30:00.000Z' })), read, CHAT)).toContain('2026-12-05 10:30 UTC');
	});

	it('leaves out what the chat saved itself and what was retired', () => {
		const later = { at: '2026-12-05T10:30:00.000Z' };
		expect(newerMemory(memory(fact('Moved to Rome', { ...later, source: CHAT })), read, CHAT.toUpperCase())).toBe('');
		expect(newerMemory(memory(fact('Moved to Rome', { ...later, retired: true })), read, CHAT)).toBe('');
	});
});
