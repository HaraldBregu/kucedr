import { Memory } from '../../../../../src/main/memory/service';
import { promptMemory } from '../../../../../src/main/memory/prompt';
import type {
	MemoryDependencies,
	MemoryState,
	SourceSession,
} from '../../../../../src/main/memory/types';

// Ten scripted conversations with the expected memory after each step. The memory model is
// scripted: a turn names the change list the model returns, so these pin what the pipeline does
// with a reply, not what a live model would reply.

const CHAT = '11111111-1111-4111-8111-111111111111';
const TOKEN = 'a1b2c3d4'.repeat(4);

function setup(initial = '') {
	let state: MemoryState = {
		config: {
			enabled: true,
			includeInPrompt: true,
			providerId: 'hosted',
			modelId: 'model',
			modelOptions: {},
			memoryType: 'both',
		},
		initialized: true,
		checkpoints: {},
		suppressed: [],
		lastSuccess: null,
	};
	let markdown = initial;
	let copy = '';
	const session: SourceSession = {
		id: CHAT,
		route: { providerId: 'hosted', modelId: 'model' },
		messages: [],
	};
	const infer = jest.fn(async () => '{"add":[],"remove":[]}');
	const dependencies: MemoryDependencies = {
		store: {
			load: () => structuredClone(state),
			save: (next) => {
				state = structuredClone(next);
			},
		},
		sources: async () => [structuredClone(session)],
		exists: async () => true,
		read: async () => markdown,
		write: async (next) => {
			markdown = next;
		},
		readCopy: async () => copy,
		writeCopy: async (next) => {
			copy = next;
		},
		writeSession: async () => undefined,
		removeSession: async () => undefined,
		infer,
		local: (providerId) => providerId === 'ollama',
		validate: () => undefined,
	};
	const memory = new Memory(dependencies);
	const facts = async (): Promise<string[]> => (await memory.list()).filter((entry) => !entry.retiredAt).map((entry) => entry.fact);
	const id = async (fact: string): Promise<string> =>
		(await memory.list()).find((entry) => entry.fact === fact)!.id;
	const turn = async (
		text: string,
		reply: { add?: [section: string, text: string][]; remove?: string[] } = {}
	): Promise<void> => {
		session.messages.push({ fingerprint: `turn-${session.messages.length}`, role: 'user', text });
		infer.mockReset();
		infer.mockResolvedValue(
			JSON.stringify({
				add: (reply.add ?? []).map(([section, fact]) => ({ section, text: fact })),
				remove: await Promise.all((reply.remove ?? []).map(id)),
			})
		);
		await memory.refresh();
	};
	return { memory, session, infer, facts, id, turn, state: () => state, markdown: () => markdown };
}

it('1. an explicit remember stores the stated fact with its qualifier', async () => {
	const h = setup();
	const saved = await h.memory.remember(' Prefers dark roast coffee,\n but only before noon. ', CHAT);
	expect(saved).toMatchObject({
		fact: 'Prefers dark roast coffee, but only before noon.',
		section: 'Remembered',
		source: CHAT,
	});
	expect(await h.facts()).toEqual(['Prefers dark roast coffee, but only before noon.']);
});

it('2. a changed preference replaces the old one', async () => {
	const h = setup();
	await h.turn('I prefer tabs.', { add: [['Preferences', 'Prefers tabs for indentation.']] });
	expect(await h.facts()).toEqual(['Prefers tabs for indentation.']);
	await h.turn('Actually, make it spaces.', {
		remove: ['Prefers tabs for indentation.'],
		add: [['Preferences', 'Prefers spaces for indentation.']],
	});
	expect(await h.facts()).toEqual(['Prefers spaces for indentation.']);
	expect((await h.memory.list())[0].section).toBe('Preferences');
});

it('3. project state updates keep one entry', async () => {
	const h = setup();
	await h.turn('Kucedr is at 1.2.2.', { add: [['Projects', 'Kucedr is at version 1.2.2.']] });
	for (const version of ['1.2.3', '1.2.4']) {
		const previous = (await h.facts())[0];
		await h.turn(`We released ${version}.`, {
			remove: [previous],
			add: [['Projects', `Kucedr is at version ${version}.`]],
		});
		expect(await h.facts()).toEqual([`Kucedr is at version ${version}.`]);
	}
	await h.turn('Still on 1.2.4.', { add: [['Projects', 'kucedr is at version 1.2.4']] });
	expect(await h.facts()).toEqual(['Kucedr is at version 1.2.4.']);
	expect(h.markdown().match(/1\.2\.4/g)).toHaveLength(1);
});

it('4. the same fact stated twice yields one entry with the earliest date', async () => {
	const created = '2026-01-01T00:00:00.000Z';
	const h = setup(`# Memory\n## Facts\n- Lives in Rome. <!-- kucedr:created:${created} -->\n`);
	expect(await h.memory.remember('lives in Rome', CHAT)).toMatchObject({
		fact: 'Lives in Rome.',
		createdAt: created,
	});
	await h.turn('I live in Rome.', { add: [['Profile', 'Lives in Rome!']] });
	expect(await h.memory.list()).toEqual([expect.objectContaining({ createdAt: created })]);
	expect(h.markdown().match(/Rome/gi)).toHaveLength(1);
});

it('5. distinct facts that share words stay separate', async () => {
	const h = setup();
	await h.memory.remember('The Kucedr app budget is 500 euros a month.');
	await h.memory.remember('The personal finance budget is tracked in a spreadsheet.');
	expect(await h.facts()).toHaveLength(2);
	await expect(h.memory.forget('app budget')).resolves.toEqual({
		removed: 1,
		facts: ['The Kucedr app budget is 500 euros a month.'],
	});
	expect(await h.facts()).toEqual(['The personal finance budget is tracked in a spreadsheet.']);
});

it('6. a forgotten fact leaves the store, retrieval and later extraction', async () => {
	const h = setup(
		'# Memory\n## Facts\n- Lives in Stuttgart.\n- Likes modern art.\n- Has a cat named Miso.\n'
	);
	await expect(h.memory.forget('art')).resolves.toEqual({
		removed: 1,
		facts: ['Likes modern art.'],
	});
	expect(await h.facts()).toEqual(['Lives in Stuttgart.', 'Has a cat named Miso.']);
	expect(await h.memory.context('Which modern art do I like?')).not.toContain('modern art');
	expect(promptMemory(await h.memory.read(), 'Which modern art do I like?')).not.toContain(
		'modern art'
	);
	expect(JSON.stringify(h.state())).not.toContain('modern art');
	await h.turn('What do you know about me?', {
		add: [
			['Facts', 'Likes modern art.'],
			['Facts', 'likes modern art'],
		],
	});
	expect(await h.facts()).toEqual(['Lives in Stuttgart.', 'Has a cat named Miso.']);
});

it('7. forgetting a subject removes every record that names it and nothing else', async () => {
	const h = setup(
		'# Memory\n## Plans\n- Weekend trip to Budapest.\n## Facts\n- The Budapest hotel is near the river.\n- Lives in Rome.\n## Summaries\n- User asked for a budapest packing list.\n'
	);
	expect((await h.memory.forget('Budapest')).removed).toBe(3);
	expect(await h.facts()).toEqual(['Lives in Rome.']);
	expect(h.markdown()).toContain('## Plans');
});

it('8. a credential in the conversation reaches neither the memory model nor the store', async () => {
	const h = setup();
	await h.turn(`The deploy token is ${TOKEN}.`);
	expect(h.infer).not.toHaveBeenCalled();
	await h.turn('Use it for staging.', { add: [['Facts', `The deploy token is ${TOKEN}.`]] });
	expect(h.infer).toHaveBeenCalledTimes(1);
	expect(h.infer.mock.calls[0][2]).not.toContain(TOKEN);
	expect(await h.facts()).toEqual([]);
	await expect(h.memory.remember(`The deploy token is ${TOKEN}.`)).rejects.toThrow(
		'does not store credentials'
	);
	const saved = await h.memory.remember('Deploys to staging on Fridays.');
	await expect(h.memory.update(saved.id, `The deploy token is ${TOKEN}.`)).rejects.toThrow(
		'does not store credentials'
	);
	expect(h.markdown()).not.toContain(TOKEN);
});

it('9. a settings edit replaces in place, merges into an existing record, and deletes one', async () => {
	const h = setup(
		`# Memory\n## Preferences\n- Prefers tea. <!-- kucedr:source:${CHAT} -->\n## Facts\n- Lives in Rome.\n- Drinks green tea.\n`
	);
	await h.memory.update(await h.id('Prefers tea.'), 'Prefers green tea.');
	expect(await h.memory.list()).toEqual([
		expect.objectContaining({ fact: 'Prefers green tea.', section: 'Preferences', source: CHAT }),
		expect.objectContaining({ fact: 'Lives in Rome.' }),
		expect.objectContaining({ fact: 'Drinks green tea.' }),
	]);
	await h.memory.update(await h.id('Drinks green tea.'), 'prefers green tea');
	expect(await h.facts()).toEqual(['Prefers green tea.', 'Lives in Rome.']);
	expect(h.markdown().match(/green tea/gi)).toHaveLength(1);
	await h.memory.forget(await h.id('Lives in Rome.'));
	expect(await h.facts()).toEqual(['Prefers green tea.']);
});

it('10. a chat on a local model is never sent to a hosted memory model', async () => {
	const h = setup();
	h.session.route = { providerId: 'ollama', modelId: 'local' };
	await h.turn('I live in Rome.', { add: [['Profile', 'Lives in Rome.']] });
	expect(h.infer).not.toHaveBeenCalled();
	expect(await h.facts()).toEqual([]);
	expect(h.state().checkpoints[CHAT]).toEqual(['turn-0']);
	h.session.route = { providerId: 'hosted', modelId: 'model' };
	await h.turn('I like tea.', { add: [['Preferences', 'Likes tea.']] });
	expect(h.infer.mock.calls[0][2]).toContain('I like tea.');
	expect(h.infer.mock.calls[0][2]).not.toContain('I live in Rome.');
	expect(await h.facts()).toEqual(['Likes tea.']);
});
