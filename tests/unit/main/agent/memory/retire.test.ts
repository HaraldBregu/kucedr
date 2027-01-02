import { applyChanges } from '../../../../../src/main/memory/apply';
import { conflictingMemories } from '../../../../../src/main/memory/conflicts';
import { expiredMemories } from '../../../../../src/main/memory/expire';
import { parseMemories } from '../../../../../src/main/memory/parse';
import { promptMemory } from '../../../../../src/main/memory/prompt';
import { retireMemories } from '../../../../../src/main/memory/retire';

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

it('leaves a retired record as it is, with the day it was retired', () => {
	const retired = retireMemories('- Lives in Rome.', new Map([[id('Lives in Rome.'), 'expired']]), new Date('2026-01-01'));
	expect(retired).toContain('kucedr:retired:2026-01-01');
	expect(retireMemories(retired, new Map([[parseMemories(retired)[0].id, 'superseded']]), new Date('2026-12-01'))).toBe(retired);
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

it('keeps a plan through its last day and never expires chat logs or what the user asked to remember', () => {
	const store = [
		'## Plans',
		'- Fair from 2026-03-01 to 2026-03-05.',
		'- Session on 2026-01-01 about plans.',
		'- Dentist on 2026-03-05. <!-- kucedr:retired:2026-03-01T00:00:00.000Z --> <!-- kucedr:reason:expired -->',
		'## Remembered',
		'- Waiting for the passport of 2026-01-01.',
	].join('\n');
	expect(expiredMemories(store, new Date('2026-03-05T23:59:59.000Z'))).toEqual([]);
	expect(expiredMemories(store, new Date('2026-03-06T00:00:00.000Z'))).toEqual([id('Fair from 2026-03-01 to 2026-03-05.')]);
});

it('flags two values for the same statement', () => {
	const entries = parseMemories('## Facts\n- Lives in Rome.\n- Lives in Lisbon.\n- Has a cat.');
	expect([...conflictingMemories(entries).keys()]).toHaveLength(2);
});

it('keeps the newest and remembered records within the chat budget, without retired ones', () => {
	const old = Array.from(
		{ length: 300 },
		(_, i) => `- Old note ${i}. <!-- kucedr:created:2026-01-01T00:00:00.000Z -->`
	);
	const store = `## Facts\n${old.join('\n')}\n- New note. <!-- kucedr:created:2026-06-01T00:00:00.000Z -->\n- Gone. <!-- kucedr:retired:2026-06-01T00:00:00.000Z --> <!-- kucedr:reason:expired -->\n## Remembered\n- Pinned note.`;
	const prompt = promptMemory(store, 'hello');
	const records = prompt.split('\n').filter((line) => line.startsWith('- '));
	expect(records.join('').length).toBeLessThanOrEqual(6000);
	expect(records.length).toBeLessThan(old.length);
	expect(prompt).toContain('Pinned note');
	expect(prompt).toContain('New note');
	expect(prompt).not.toContain('Gone');
});
