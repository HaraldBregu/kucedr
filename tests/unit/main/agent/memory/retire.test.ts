import { applyChanges } from '../../../../../src/main/memory/apply';
import { conflictingMemories } from '../../../../../src/main/memory/conflicts';
import { expiredMemories } from '../../../../../src/main/memory/expire';
import { parseMemories } from '../../../../../src/main/memory/parse';
import { promptMemory } from '../../../../../src/main/memory/prompt';
import { scrubRunContext } from '../../../../../src/main/agent/session/session_scrub_run_context';

jest.mock('../../../../../src/main/agent/session/session_persist', () => ({ persist: jest.fn() }));

const id = (fact: string): string => parseMemories(`- ${fact}`)[0].id;

it('retires a replaced record and deletes and suppresses a removed one', () => {
	const store = '# Memory\n## Facts\n- Lives in Rome.\n- Has a cat.\n';
	const replaced = applyChanges(
		store,
		{ add: [{ section: 'Facts', text: 'Lives in Lisbon.' }], remove: [id('Lives in Rome.')] },
		[]
	);
	expect(replaced.markdown).toMatch(
		/- Lives in Rome\. <!-- kucedr:retired:\S+ --> <!-- kucedr:reason:superseded:/
	);
	expect(replaced.suppressed).toEqual([]);
	const removed = applyChanges(store, { add: [], remove: [id('Has a cat.')] }, []);
	expect(removed.markdown).not.toContain('cat');
	expect(removed.suppressed).toEqual([id('Has a cat.')]);
});

it('expires dated plans and old awaiting items only', () => {
	const store = [
		'## Plans',
		'- Trip on 2026-01-10.',
		'- Trip on 2099-01-10.',
		'## Facts',
		'- Born on 1990-05-01.',
		'- Waiting for the visa. <!-- kucedr:created:2026-01-01T00:00:00.000Z -->',
	].join('\n');
	expect(expiredMemories(store, new Date('2026-12-09'))).toEqual([
		id('Trip on 2026-01-10.'),
		id('Waiting for the visa.'),
	]);
});

it('flags two values for the same statement', () => {
	const entries = parseMemories('## Facts\n- Lives in Rome.\n- Lives in Lisbon.\n- Has a cat.');
	expect([...conflictingMemories(entries).keys()]).toHaveLength(2);
});

it('keeps the newest and remembered records within the chat budget, without retired ones', () => {
	const old = Array.from(
		{ length: 30 },
		(_, i) => `- Old note ${i}. <!-- kucedr:created:2026-01-01T00:00:00.000Z -->`
	);
	const store = `## Facts\n${old.join('\n')}\n- New note. <!-- kucedr:created:2026-06-01T00:00:00.000Z -->\n- Gone. <!-- kucedr:retired:2026-06-01T00:00:00.000Z --> <!-- kucedr:reason:expired -->\n## Remembered\n- Pinned note.`;
	const prompt = promptMemory(store, 'hello');
	expect(prompt.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(20);
	expect(prompt).toContain('Pinned note');
	expect(prompt).toContain('New note');
	expect(prompt).not.toContain('Gone');
});

it('drops forgotten records from stored run contexts and leaves other sections', () => {
	const context =
		'# Run context\n\n## Memory\nIntro.\n- Lives in Rome.\n- Has a cat.\n\n## Background work\n- task 1: running';
	const state = {
		messages: [
			{
				role: 'user',
				content: [{ type: 'text', internal: true, runContext: true, text: context }],
			},
		],
	};
	scrubRunContext(
		state as never,
		'## Facts\n- Has a cat. <!-- kucedr:created:2026-01-01T00:00:00.000Z -->'
	);
	const text = (state.messages[0].content[0] as { text: string }).text;
	expect(text).toContain('Has a cat.');
	expect(text).toContain('- task 1: running');
	expect(text).not.toContain('Rome');
});
