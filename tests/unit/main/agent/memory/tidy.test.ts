import { parseMemories } from '../../../../../src/main/memory/parse';
import { Memory } from '../../../../../src/main/memory/service';
import { tidyMemory } from '../../../../../src/main/memory/tidy';
import type { MemoryDependencies, MemoryState, SourceSession } from '../../../../../src/main/memory/types';

const id = (fact: string): string => parseMemories(`- ${fact}`)[0].id;
const record = (fact: string, day: string, source = 'chat'): string =>
	`- ${fact} <!-- kucedr:source:${source} --> <!-- kucedr:created:${day}T10:00:00.000Z -->`;
const live = (markdown: string): string[] => parseMemories(markdown).filter((entry) => !entry.retiredAt).map((entry) => entry.fact);
const merge = (...merges: { from: string[]; text: string }[]): string => JSON.stringify({ merge: merges });
const config = { enabled: true, includeInPrompt: true, providerId: 'provider', modelId: 'model', modelOptions: {}, memoryType: 'both' as const };

const OLD = 'The shop closes at six in the evening.';
const NEW = 'The shop closes at seven in the evening now.';
const NOTES = ['Has a cat.', 'Works in Lisbon.', 'Rides a bike.', 'Plays the flute.'];
const facts = ['## Facts', record(OLD, '2026-01-01', 'first'), record(NEW, '2026-03-01', 'second'), ...NOTES.map((note) => record(note, '2026-02-01'))].join('\n');
const tidy = (markdown: string, answer: string | ((section: string) => string), suppressed: string[] = []) => {
	const infer = jest.fn(async (_config: unknown, _system: string, request: string) => (typeof answer === 'string' ? answer : answer(request.match(/section "(.+?)"/)![1])));
	return { infer, result: tidyMemory({ infer }, config, markdown, suppressed, new AbortController().signal, 'chat') };
};

describe('tidyMemory', () => {
	it('puts one record in the place of several, dated as the newest, and keeps the old ones as retired', async () => {
		const { infer, result } = tidy(facts, `\`\`\`json\n${merge({ from: [id(OLD), id(NEW)], text: 'The shop closes at seven. (saved 2026-03-01)' })}\n\`\`\``);
		const next = await result;
		const entries = parseMemories(next);
		expect(live(next)).toEqual(expect.arrayContaining(['The shop closes at seven.', ...NOTES]));
		expect(live(next)).toHaveLength(5);
		expect(entries.find((entry) => entry.fact === 'The shop closes at seven.')).toMatchObject({ section: 'Facts', source: 'second', createdAt: '2026-03-01T10:00:00.000Z' });
		for (const fact of [OLD, NEW]) expect(entries.find((entry) => entry.fact === fact)).toMatchObject({ retiredAt: expect.any(String), reason: `superseded:${id('The shop closes at seven.')}` });
		expect(infer.mock.calls[0][2]).toContain(`- [${id(OLD)}] ${OLD} (saved 2026-01-01)`);
	});

	it.each([
		['names a record that does not exist', { from: [id(OLD), 'memory-0123456789abcdef'], text: 'Shop closes at seven.' }],
		['is longer than what it replaces', { from: [id('Has a cat.')], text: 'Has a cat that is grey and old.' }],
		['holds something private', { from: [id(OLD), id(NEW)], text: 'The password is tulip.' }],
		['says what another record says', { from: [id(OLD), id(NEW)], text: 'Has a cat.' }],
		['brings back what the user deleted', { from: [id(OLD), id(NEW)], text: 'Closes at seven.' }],
	])('leaves memory as it is when a merge %s', async (_name, change) => {
		await expect(tidy(facts, merge(change), [id('Closes at seven.')]).result).resolves.toBe(facts);
	});

	it('uses each record once', async () => {
		const next = await tidy(facts, merge({ from: [id(OLD), id(NEW)], text: 'Closes at seven.' }, { from: [id(NEW), id('Has a cat.')], text: 'Cat shop.' })).result;
		expect(live(next)).toEqual(expect.arrayContaining(['Closes at seven.', ...NOTES]));
		expect(live(next)).toHaveLength(5);
	});

	it('takes nothing from an answer that would drop more than a third of a section, and still tidies the others', async () => {
		const markdown = `${facts}\n## Plans\n${record('Buy paint for the kitchen walls.', '2026-01-01')}\n${record('Buy white paint for the kitchen.', '2026-01-02')}\n${record('Visit Porto.', '2026-01-02')}`;
		const next = await tidy(markdown, (section) =>
			section === 'Facts' ? merge({ from: [id(OLD), id(NEW), id('Has a cat.'), id('Works in Lisbon.')], text: 'Everything.' }) : merge({ from: [id('Buy paint for the kitchen walls.'), id('Buy white paint for the kitchen.')], text: 'Buy white kitchen paint.' })
		).result;
		expect(live(next)).toEqual([OLD, NEW, ...NOTES, 'Visit Porto.', 'Buy white kitchen paint.']);
	});

	it('shows the model neither what the user asked to remember nor what is private or retired', async () => {
		const markdown = [
			'## Remembered',
			record('Call me Sam.', '2026-01-01'),
			record('My name is Sam.', '2026-01-01'),
			'## Facts',
			record('Has a cat.', '2026-01-01'),
			record('Has two dogs.', '2026-01-01'),
			record('My password is tulip.', '2026-01-01'),
			`${record('Lives in Rome.', '2026-01-01')} <!-- kucedr:retired:2026-02-01T00:00:00.000Z --> <!-- kucedr:reason:expired -->`,
		].join('\n');
		const { infer, result } = tidy(markdown, merge());
		await expect(result).resolves.toBe(markdown);
		expect(infer).toHaveBeenCalledTimes(1);
		expect(infer.mock.calls[0][2]).toContain('Has two dogs.');
		for (const kept of ['Sam', 'tulip', 'Rome']) expect(infer.mock.calls[0][2]).not.toContain(kept);
	});

	it('fails when the model gives no usable answer', async () => {
		await expect(tidy(facts, 'I tidied everything.').result).rejects.toThrow();
		await expect(tidy(facts, JSON.stringify({ merge: [], note: 'extra' })).result).rejects.toThrow();
		await expect(tidy(facts, merge({ from: [id(OLD), id(NEW)], text: 'Shop. <!-- kucedr:created:2030-01-01T00:00:00.000Z -->' })).result).rejects.toThrow();
	});
});

describe('the daily tidy-up', () => {
	const settled = async (): Promise<void> => {
		for (let turn = 0; turn < 60; turn += 1) await new Promise((resolve) => setImmediate(resolve));
	};
	const setup = (records: number, options: Partial<MemoryState> = {}) => {
		let state: MemoryState = { config, initialized: true, checkpoints: {}, suppressed: [], lastSuccess: null, ...options };
		let markdown = ['## Facts', ...Array.from({ length: records }, (_, index) => record(`Fact number ${index} of the list.`, '2026-12-30'))].join('\n');
		const files = { copy: '' };
		const sessions: SourceSession[] = [{ id: 'chat', route: { providerId: 'provider', modelId: 'model' }, messages: [] }];
		const answers = { tidy: merge({ from: [id('Fact number 0 of the list.'), id('Fact number 1 of the list.')], text: 'Facts 0 and 1.' }) };
		const infer = jest.fn(async (_config: unknown, system: string) => (system.startsWith('You tidy') ? answers.tidy : '{"add":[],"remove":[]}'));
		const dependencies: MemoryDependencies = {
			store: { load: () => structuredClone(state), save: (next) => void (state = structuredClone(next)) },
			sources: async (session?: string) => structuredClone(sessions).filter((item) => !session || item.id === session),
			exists: async () => true,
			read: async () => markdown,
			write: jest.fn(async (next: string) => void (markdown = next)),
			readCopy: async () => files.copy,
			writeCopy: async (next) => void (files.copy = next),
			writeSession: async () => undefined,
			removeSession: async () => undefined,
			infer,
			local: () => false,
			validate: () => undefined,
		};
		const memory = new Memory(dependencies);
		const tidied = (): number => infer.mock.calls.filter(([, system]) => system.startsWith('You tidy')).length;
		const chat = async (): Promise<void> => {
			await memory.capture('chat', [], sessions[0].route);
			jest.advanceTimersByTime(120_000);
			await settled();
		};
		return { memory, infer, answers, files, dependencies, tidied, chat, state: () => state, markdown: () => markdown, setMarkdown: (next: string) => void (markdown = next) };
	};

	beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-30T12:00:00.000Z'), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] }));
	afterEach(() => jest.useRealTimers());

	it('runs after a chat once ten records are new, at most once a day, and keeps memory as it was before beside it', async () => {
		const h = setup(10);
		await h.memory.start();
		const before = h.markdown();
		await h.chat();
		expect(h.tidied()).toBe(1);
		expect(h.files.copy).toBe(before);
		expect(live(h.markdown())).toContain('Facts 0 and 1.');
		h.setMarkdown([h.markdown(), ...Array.from({ length: 12 }, (_, index) => record(`Later fact ${index}.`, '2026-12-31'))].join('\n'));
		await h.chat();
		expect(h.tidied()).toBe(1);
		jest.setSystemTime(new Date('2026-12-31T12:30:00.000Z'));
		await h.chat();
		expect(h.tidied()).toBe(2);
		await h.memory.stop();
	});

	it('leaves a memory with fewer than ten new records alone', async () => {
		const h = setup(9);
		await h.memory.start();
		await h.chat();
		expect(h.tidied()).toBe(0);
		await h.memory.stop();
	});

	it('waits a day after a tidy-up that failed too, and changes nothing', async () => {
		const h = setup(10);
		h.answers.tidy = 'no';
		await h.memory.start();
		const before = h.markdown();
		await h.chat();
		expect(h.memory.status().error).toBeTruthy();
		await h.chat();
		expect(h.tidied()).toBe(1);
		expect(h.markdown()).toBe(before);
		await h.memory.stop();
	});

	it('gives up its result when the user changed memory in the meantime', async () => {
		const h = setup(10);
		await h.memory.start();
		h.infer.mockImplementation(async (_config, system) => {
			if (!system.startsWith('You tidy')) return '{"add":[],"remove":[]}';
			await h.memory.forget('Fact number 9');
			return h.answers.tidy;
		});
		await h.chat();
		expect(h.tidied()).toBe(1);
		expect(h.markdown()).not.toContain('Fact number 9');
		expect(h.markdown()).not.toContain('Facts 0 and 1.');
		expect(h.files.copy).toBe('');
		await h.memory.stop();
	});

	it('deletes from the copy what the user deletes', async () => {
		const h = setup(10);
		await h.memory.start();
		await h.chat();
		expect(h.files.copy).toContain('Fact number 5');
		await h.memory.forget('Fact number 5');
		expect(h.files.copy).not.toContain('Fact number 5');
		await h.memory.update(id('Fact number 6 of the list.'), 'Another fact.');
		expect(h.files.copy).not.toContain('Fact number 6');
		expect(h.files.copy).toContain('Fact number 7');
		await h.memory.clear();
		expect(h.files.copy).toBe('');
		expect(h.markdown()).toBe('');
		await h.memory.stop();
	});
});
