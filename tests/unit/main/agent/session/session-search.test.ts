import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listSessions, searchSessions } from '../../../../../src/main/agent/session';
import type { Message } from '../../../../../src/main/agent/types';
import { channelRecord } from '../../../../../src/main/channels/record';

let root: string;

function store(messages: Partial<Message>[], info: Record<string, unknown> = {}, at = Date.now()): string {
	const id = randomUUID();
	const folder = path.join(root, id);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, 'info.json'), JSON.stringify({ type: 'main', ...info }));
	fs.writeFileSync(path.join(folder, 'messages.json'), JSON.stringify(messages));
	fs.utimesSync(path.join(folder, 'messages.json'), at / 1000, at / 1000);
	return id;
}
const user = (content: Message['content']): Partial<Message> => ({ role: 'user', content });
const reply = (content: string): Partial<Message> => ({ role: 'assistant', content });

beforeEach(() => (root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-session-search-'))));
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

it('finds what the user and the assistant wrote, in the chats of this workspace only', async () => {
	const asked = store([user('Where is the Eiffel Tower?'), reply('In Paris.')], {}, 1_000_000);
	const answered = store([user('Name a sight'), reply('The EIFFEL tower')], { title: ' Sights ', archived: true }, 2_000_000);
	store([user('eiffel')], { workspace: 'project' });
	for (const type of ['task', 'health', 'subagent', 'voice']) store([user('eiffel')], { type });

	expect(await searchSessions(root, ' eiffel ', 'default')).toEqual([
		{ id: answered, title: 'Sights', lastMessageAtMs: 2_000_000, archived: true, snippets: ['The EIFFEL tower'], position: 1 },
		{ id: asked, title: 'Where is the Eiffel Tower?', lastMessageAtMs: 1_000_000, archived: false, snippets: ['Where is the Eiffel Tower?'], position: 0 },
	]);
	expect((await searchSessions(root, 'eiffel', 'project')).map(({ title }) => title)).toEqual(['eiffel']);
	expect(await searchSessions(root, '  ', 'default')).toEqual([]);
	expect(await searchSessions(path.join(root, 'none'), 'eiffel', 'default')).toEqual([]);
});

it('never finds what the app wrote for the model alone, nor what tools gave back', async () => {
	store([
		{ role: 'system', content: 'secret instructions' },
		user([{ type: 'text', text: 'secret note', internal: true }, { type: 'text', text: 'Hello' }]),
		{ role: 'assistant', content: 'Read.', toolCalls: [{ id: 't', name: 'read', args: {}, result: { content: 'secret file' } }] as never },
	]);
	expect(await searchSessions(root, 'secret', 'default')).toEqual([]);
	expect(await searchSessions(root, 'hello', 'default')).toHaveLength(1);
});

it('leaves out the chats that came from a chat app', async () => {
	const id = store([user('from my phone')]);
	channelRecord('telegram', (record) => Object.assign(record, { chats: { [id]: '1' } }));
	expect(await searchSessions(root, 'phone', 'default')).toEqual([]);
	channelRecord('telegram', (record) => Object.assign(record, { chats: {} }));
	expect(await searchSessions(root, 'phone', 'default')).toHaveLength(1);
});

it('shows the words around the first two finds and where the first one stands in the chat', async () => {
	const long = `${'a '.repeat(40)}needle\n\n${'b '.repeat(80)}`;
	store([user('Start'), { ...reply('Looking.'), toolCalls: [{ id: 't', name: 'read', args: {}, result: { content: 'x' } }] as never }, reply(long), user('a needle'), user('third needle')]);
	const [{ snippets, position }] = await searchSessions(root, 'needle', 'default');
	expect(position).toBe(3);
	expect(snippets).toHaveLength(2);
	expect(snippets[0]).toMatch(/^…a a .*needle b b/);
	expect(snippets[0].length).toBeLessThan(140);
	expect(snippets[1]).toBe('a needle');
});

it('goes on past a chat that cannot be read', async () => {
	const damaged = store([user('needle')]);
	fs.writeFileSync(path.join(root, damaged, 'messages.json'), '[{"role":"us');
	const whole = store([user('needle')]);
	fs.writeFileSync(path.join(root, whole, 'info.json'), 'not json');
	expect((await searchSessions(root, 'needle', 'default')).map(({ id }) => id)).toEqual([whole]);
});

it('lists a chat by its type, workspace and bot, and marks what runs in it', () => {
	const mine = store([user('Mine')]);
	const bots = store([user('Of a bot')], { bot: 'adam', delegatedBy: 'main', terminal: { program: 'claude' }, model: { providerId: '', modelId: '', harness: { id: 'codex' } } });
	const gone = store([user('Of a bot that is gone')], { bot: 'eve' });
	const coded = store([user('On an agent')], { model: { providerId: '', modelId: '', harness: { id: 'codex' } } });
	store([user('A task')], { type: 'task' });
	store([user('Elsewhere')], { workspace: 'project' });
	fs.mkdirSync(path.join(root, 'not-a-chat'));
	const known = new Set(['adam']);

	expect(new Set(listSessions(root, 'main', 'default', null, known).map(({ id }) => id))).toEqual(new Set([mine, gone, coded]));
	expect(listSessions(root, 'main', 'default', 'adam', known)).toMatchObject([{ id: bots, bot: 'adam', delegatedBy: 'main', program: 'claude' }]);
	expect(listSessions(root, 'main', 'default', 'adam', known)[0]).not.toHaveProperty('harness');
	expect(listSessions(root, 'main', 'default', true, known).map(({ id }) => id)).toEqual([bots]);
	expect(listSessions(root, 'main', 'default', null, known).find(({ id }) => id === coded)?.harness).toBe('codex');
	expect(listSessions(root, 'task').map(({ title }) => title)).toEqual(['A task']);
	expect(listSessions(root, 'main', 'project').map(({ title }) => title)).toEqual(['Elsewhere']);
});

it('still lists a chat whose record is damaged, as one to keep', () => {
	const id = store([user('Precious')]);
	fs.writeFileSync(path.join(root, id, 'info.json'), '');
	expect(listSessions(root)).toMatchObject([{ id, title: 'Precious', pinned: true }]);
});
