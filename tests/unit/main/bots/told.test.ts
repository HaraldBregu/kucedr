import os from 'node:os';
import path from 'node:path';
import type { Bot } from '../../../../src/shared/bot';
import { pendingBots } from '../../../../src/main/agent/session/session_pending_bots';
import { botLoops } from '../../../../src/main/bots/loops';
import { botNow } from '../../../../src/main/bots/now';
import { botOthers } from '../../../../src/main/bots/others';
import { botPeers } from '../../../../src/main/bots/peers';
import { botStore } from '../../../../src/main/bots/store';
import { taskedBot } from '../../../../src/main/bots/tasked';

const bot = (id: string, more: Partial<Bot> = {}): Bot => ({ id, name: id, description: '', createdAt: '2026-01-01T00:00:00.000Z', ...more }) as Bot;

afterEach(() => {
	botLoops.clear();
	pendingBots.clear();
	botStore().set('bots', []);
});

it('a chat is told what the other chats of its bot are at, and nothing of its own', () => {
	const loop = (session: string, task: string) => ({ session, task, kind: 'chat' as const, since: '09:00' });
	botLoops.set('one', [loop('here', 'Write')]);
	expect(botNow('one', 'here')).toBe('');
	botLoops.set('one', [loop('here', 'Write'), loop('there', 'Read')]);
	expect(botNow('one', 'here')).toContain('since 09:00, in a chat with the user: "Read"');
	expect(botNow('one', 'here')).not.toContain('Write');
});

it('a chat on a coding agent is told of the chats of its own bot only', () => {
	botStore().set('bots', [bot('one'), bot('two')]);
	const entry = (id: string) => ({ id, task: `work of ${id}`, status: 'running', startedAt: new Date().toISOString(), changedFiles: [] });
	const coding = { activity: () => ({ approvals: [], sessions: ['here', 'mine', 'theirs', 'nobodys'].map(entry) }) } as never;
	for (const [session, id] of [['here', 'one'], ['mine', 'one'], ['theirs', 'two']]) pendingBots.set(session, id);
	const told = botOthers(coding, path.join(os.tmpdir(), 'no-chats'), 'here');
	expect(told).toContain('work of mine');
	for (const other of ['here', 'theirs', 'nobodys']) expect(told).not.toContain(`work of ${other}`);
});

it('a bot is told of the bots of its workspace that are switched on', () => {
	const one = bot('one');
	botStore().set('bots', [one, bot('two'), bot('off', { disabled: true }), bot('away', { workspace: 'other' })]);
	const told = botPeers(one);
	expect(told).toContain('- two');
	for (const other of ['one', 'off', 'away']) expect(told).not.toContain(`- ${other}`);
});

it('a task on a model of its own keeps the effort of the bot only for the same model', () => {
	const model = { providerId: 'a', modelId: 'x' };
	const one = bot('one', { model, effort: 'high' });
	const run = (more: object): Bot => taskedBot(one, { id: 't', text: 'x', ...more });
	expect(run({})).toEqual(one);
	expect(run({ model })).toEqual(one);
	expect(run({ model: { providerId: 'a', modelId: 'y' } })).toEqual(bot('one', { model: { providerId: 'a', modelId: 'y' } }));
	expect(run({ model, effort: 'low' })).toMatchObject({ effort: 'low' });
});

it('bots saved by an earlier version keep what they do, and an entry that is none is left out', () => {
	const saved = JSON.stringify({ bots: [{ id: 'one', prompt: 'Researches markets.', description: 'Short.' }, null, { id: 'two', description: 'Writes.' }] });
	jest.isolateModules(() => {
		jest.doMock('../../../../src/main/shared/open_store', () => ({
			openStore: ({ deserialize }: { deserialize: (text: string) => object }) => new Map(Object.entries(deserialize(saved))),
		}));
		const { botStore: open } = jest.requireActual<typeof import('../../../../src/main/bots/store')>('../../../../src/main/bots/store');
		expect(open().get('bots')).toEqual([{ id: 'one', description: 'Researches markets.' }, { id: 'two', description: 'Writes.' }]);
	});
});
