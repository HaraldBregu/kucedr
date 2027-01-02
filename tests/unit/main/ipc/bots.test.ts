import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dialog } from 'electron';
import type { AgentSessionSummary } from '../../../../src/shared/agent_types';
import type { Bot, BotInput, BotTask } from '../../../../src/shared/bot';

const handlers = new Map<string, (...args: unknown[]) => unknown>();
const assertTrusted = jest.fn();
const serveHooks = jest.fn(async () => 4711);

jest.mock('../../../../src/main/ipc/core/gateway', () => ({
	registerCommandWithEvent: (channel: string, handler: never) => handlers.set(channel, handler),
	registerQueryWithEvent: (channel: string, handler: never) => handlers.set(channel, handler),
}));
jest.mock('../../../../src/main/ipc/core/trusted', () => ({
	TrustedRenderer: jest.fn().mockImplementation(() => ({ assert: assertTrusted })),
}));
jest.mock('../../../../src/main/tasks/tasks_hook_serve', () => ({ serveHooks }));

import { pendingBots } from '../../../../src/main/agent/session/session_pending_bots';
import { saveNotes } from '../../../../src/main/bots/board/save';
import { listenBots } from '../../../../src/main/bots/listen';
import { botMemory } from '../../../../src/main/bots/memory';
import { botStore } from '../../../../src/main/bots/store';
import { eventListeners } from '../../../../src/main/events/state';
import { BotsIpc } from '../../../../src/main/ipc/bots';
import { dropMemory } from '../../../../src/main/memory/drop';
import { memoryFor } from '../../../../src/main/memory/for';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { readWorkspaces } from '../../../../src/main/workspaces/read';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { withinWorkspace } from '../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import type { BoardNote } from '../../../../src/shared/board';
import { BotChannels } from '../../../../src/shared/ipc_channels_definitions';
import type { MemoryEntry } from '../../../../src/shared/memory_types';

const event = { sender: { id: 1 } };
const harness = {
	atWork: jest.fn(() => false),
	dropShells: jest.fn(async () => undefined),
	listSessions: jest.fn((_bot?: string): AgentSessionSummary[] => []),
	moveSession: jest.fn(async () => undefined),
	pause: jest.fn(),
	runTask: jest.fn(),
	stopBot: jest.fn(async () => undefined),
	terminals: { stopBot: jest.fn() },
};
const AVATAR = { from: '#112233', to: '#445566', angle: 90, shadow: 'none' as const };
const TASK: BotTask = { id: 'watch', text: 'Look at it', trigger: { kind: 'task', task: 'other', on: 'end' } };
const bot = (id: string, more: Partial<Bot> = {}): Bot => ({ id, name: id, description: '', avatar: AVATAR, createdAt: '2026-01-01T00:00:00.000Z', ...more }) as Bot;
const input = (name: string, more: Partial<BotInput> = {}): BotInput => ({ name, description: '', avatar: AVATAR, ...more });
const stored = (id: string): Bot | undefined => botStore().get('bots').find((item) => item.id === id);
const call = <T = unknown>(name: keyof typeof BotChannels, ...args: unknown[]): T => handlers.get(BotChannels[name])!(event, ...args) as T;
const chatOf = (id: string): string => {
	const session = randomUUID();
	pendingBots.set(session, id);
	return session;
};
let folder: string;
let away: string;

beforeEach(() => {
	assertTrusted.mockReset();
	harness.listSessions.mockReturnValue([]);
	harness.dropShells.mockResolvedValue(undefined);
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-bots-ipc-')));
	mkdirSync(path.join(folder, 'shop'));
	away = createWorkspace(path.join(folder, 'shop')).id;
	botStore().set('bots', [bot('one', { tasks: [TASK] }), bot('two', { tasks: [{ id: 'other', text: 'Do it' }] }), bot('away', { workspace: away })]);
	saveNotes([]);
	new BotsIpc().register({ windows: {} as never, apps: {} as never, bots: harness as never });
});

afterEach(() => {
	listenBots(null as never);
	writeWorkspaces(readWorkspaces().filter(({ id }) => id !== away));
	rmSync(folder, { recursive: true, force: true });
});

it('answers only the pages of the app', async () => {
	assertTrusted.mockImplementation(() => {
		throw new Error('Privileged IPC is unavailable to this renderer.');
	});
	const before = botStore().get('bots');
	for (const channel of handlers.keys())
		await expect((async () => handlers.get(channel)!(event, 'one', true, { task: 'watch' }))()).rejects.toThrow('Privileged IPC is unavailable to this renderer.');
	expect(handlers.size).toBeGreaterThan(15);
	expect(botStore().get('bots')).toEqual(before);
	expect(harness.pause).not.toHaveBeenCalled();
});

describe('pause', () => {
	it('stops one background task from starting by itself, and lets it go on', () => {
		const run = jest.fn();
		listenBots(run);
		const ended = (): void => {
			for (const listener of eventListeners) listener({ type: 'bot.finished', source: 'bot/two', id: randomUUID(), time: '', payload: { bot: 'two', task: 'other', workspaceId: 'default', chain: ['two', 'other'] } } as never);
		};
		ended();
		expect(run).toHaveBeenCalledTimes(1);

		call('pause', 'one', true, { task: 'watch' });
		expect(stored('one')?.tasks).toEqual([{ ...TASK, paused: true }]);
		ended();
		expect(run).toHaveBeenCalledTimes(1);

		call('pause', 'one', false, { task: 'watch' });
		expect(stored('one')?.tasks).toEqual([TASK]);
		ended();
		expect(run).toHaveBeenCalledTimes(2);
		expect(harness.pause).not.toHaveBeenCalled();
	});

	it('pauses one terminal of the bot', () => {
		const session = chatOf('one');
		call('pause', 'one', true, { session });
		call('pause', 'one', false, { session });
		expect(harness.pause.mock.calls).toEqual([
			[session, true],
			[session, false],
		]);
		expect(stored('one')?.tasks).toEqual([TASK]);
	});

	it.each([
		['a bot that is not there', ['gone', true, { task: 'watch' }], 'Bot not found.'],
		['a bot of another workspace', ['away', true, { task: 'watch' }], 'Bot not found.'],
		['a task of another bot', ['one', true, { task: 'other' }], 'That background task no longer exists.'],
		['a chat of no bot', ['one', true, { session: randomUUID() }], 'Invalid chat id.'],
		['a chat id that is none', ['one', true, { session: { toString: () => '../one' } }], 'Invalid chat id.'],
		['the bot as a whole', ['one', true], 'Invalid chat id.'],
	])('refuses %s', (_name, args, message) => {
		const before = botStore().get('bots');
		expect(() => call('pause', ...args)).toThrow(message);
		expect(harness.pause).not.toHaveBeenCalled();
		expect(botStore().get('bots')).toEqual(before);
	});

	it('refuses the chat of another bot', () => {
		expect(() => call('pause', 'one', true, { session: chatOf('two') })).toThrow('Invalid chat id.');
		expect(harness.pause).not.toHaveBeenCalled();
	});
});

describe('start', () => {
	it('opens a chat with the bot, or a terminal that its list shows at once', () => {
		const chat = randomUUID();
		const terminal = randomUUID();
		call('start', 'one', chat);
		call('start', 'one', terminal, 'claude');
		const { sessions } = resolveWorkspace('default');
		expect(pendingBots.get(chat)).toBe('one');
		expect(existsSync(path.join(sessions, chat))).toBe(false);
		expect(existsSync(path.join(sessions, terminal))).toBe(true);
	});

	it('opens no terminal of a disabled bot, but still its chat, where its settings are', () => {
		botStore().set('bots', [bot('one', { disabled: true })]);
		const terminal = randomUUID();
		expect(() => call('start', 'one', terminal, 'claude')).toThrow('This bot is disabled. Enable it in its settings first.');
		expect(pendingBots.has(terminal)).toBe(false);
		expect(() => call('start', 'one', randomUUID())).not.toThrow();
	});

	it.each([
		['a chat id that leads out of the chats', ['one', '../../one'], 'Invalid chat id.'],
		['a program it does not know', ['one', randomUUID(), 'rm'], 'Invalid terminal program.'],
		['a bot of another workspace', ['away', randomUUID()], 'Bot not found.'],
	])('refuses %s', (_name, args, message) => {
		expect(() => call('start', ...args)).toThrow(message);
		expect(pendingBots.has(args[1])).toBe(false);
	});
});

describe('settings', () => {
	it('makes a bot in the workspace named, and otherwise in the open one', () => {
		expect(call<Bot>('create', input('Ada'))).toMatchObject({ name: 'Ada', workspace: 'default' });
		expect(call<Bot>('create', input('Ada'), away)).toMatchObject({ name: 'Ada', workspace: away });
		expect(() => call('create', input('Ada'), 'gone')).toThrow('Workspace not found.');
		expect(call<Bot[]>('list').map(({ name }) => name)).toEqual(['one', 'two', 'Ada']);
	});

	it('stops what a bot does when it is switched off, once', async () => {
		await call('update', 'one', input('one', { tasks: [TASK], disabled: true }));
		expect(harness.stopBot.mock.calls).toEqual([['one']]);
		await call('update', 'one', input('one', { tasks: [TASK], disabled: true, detail: 'Developer' }));
		await call('update', 'one', input('one', { tasks: [TASK] }));
		expect(harness.stopBot).toHaveBeenCalledTimes(1);
	});

	it('saves only the fields that changed, over what another window saved meanwhile', async () => {
		botStore().set('bots', [bot('one', { description: 'Saved elsewhere.', tasks: [{ id: 'new', text: 'Added elsewhere' }] })]);
		await call('update', 'one', input('Engel', { description: 'Stale.' }), { fields: ['name'], tasks: [] });
		expect(stored('one')).toMatchObject({ name: 'Engel', description: 'Saved elsewhere.', tasks: [{ id: 'new', text: 'Added elsewhere' }] });
	});

	it('checks a bot of another workspace against its own workspace', async () => {
		botStore().set('bots', [bot('one'), bot('away', { workspace: away })]);
		await expect(call('update', 'away', input('One'))).resolves.toMatchObject({ name: 'One', workspace: away });
		await expect(call('update', 'one', input('One', { tasks: [{ text: 'Wait', trigger: { kind: 'event', bot: 'away' } }] }))).rejects.toThrow('The bot to wait for was not found in this workspace.');
	});

	it('stops a bot and closes its shells before it removes it', async () => {
		harness.dropShells.mockImplementation(async () => {
			expect(harness.stopBot).toHaveBeenCalledWith('one');
			expect(stored('one')).toBeDefined();
		});
		await call('remove', 'one');
		expect(harness.dropShells).toHaveBeenCalledWith('one');
		expect(stored('one')).toBeUndefined();
	});

	it('moves a bot with its chats, unless it has work open', async () => {
		harness.listSessions.mockReturnValue([{ id: 'chat-1' }, { id: 'chat-2' }] as never);
		harness.atWork.mockReturnValueOnce(true);
		await expect(call('move', 'two', away)).rejects.toThrow('The bot has work open. Move it when that is done or stopped.');
		await expect(call('move', 'away', 'default')).rejects.toThrow('Bot not found.');
		expect(harness.moveSession).not.toHaveBeenCalled();

		await call('move', 'two', away);
		expect(stored('two')).toMatchObject({ workspace: away });
		expect(harness.terminals.stopBot).toHaveBeenCalledWith('two');
		expect(harness.moveSession.mock.calls).toEqual([
			['chat-1', away],
			['chat-2', away],
		]);
	});

	it('copies a bot of the open workspace only', () => {
		expect(() => call('copy', 'away', 'default')).toThrow('Bot not found.');
		call('copy', 'two', away);
		expect(botStore().get('bots').at(-1)).toMatchObject({ name: 'two', workspace: away });
	});
});

it('runs a background task of a bot of the open workspace by hand', () => {
	call('run', 'one', 'watch');
	expect(harness.runTask.mock.calls).toEqual([['one', 'watch', 'manual']]);
	expect(() => call('run', 'away', 'watch')).toThrow('Bot not found.');
});

it('gives the address of a saved webhook task, and none of a bot of another workspace', async () => {
	const hook = Buffer.from('secret').toString('base64');
	const hooked: BotTask = { id: 'hook', text: 'Deploy', trigger: { kind: 'webhook' }, hook };
	botStore().set('bots', [bot('one', { tasks: [hooked, { id: 'plain', text: 'Plain' }] }), bot('away', { workspace: away, tasks: [hooked] })]);
	expect(await call('hook', 'one', 'hook')).toEqual({ port: 4711, token: 'secret' });
	for (const [id, task] of [['one', 'plain'], ['away', 'hook'], ['one', 'gone']]) await expect(call('hook', id, task)).rejects.toThrow('This task has no address yet. Save the bot first.');
});

it('lets a files trigger watch only a folder inside the one the bot works in', async () => {
	const root = path.join(folder, 'root');
	mkdirSync(path.join(root, 'inbox'), { recursive: true });
	const pick = (picked: string[]): unknown => jest.mocked(dialog.showOpenDialog).mockResolvedValueOnce({ canceled: !picked.length, filePaths: picked } as never);
	pick([path.join(root, 'inbox')]);
	expect(await call('folder', root)).toBe('inbox');
	pick([folder]);
	await expect(call('folder', root)).rejects.toThrow(`The trigger folder must be inside ${root}.`);
	pick([]);
	expect(await call('folder', root)).toBeUndefined();
});

it('lists the bots of every workspace with the chats the user has with them', () => {
	botStore().set('bots', [bot('one'), bot('away', { workspace: away }), bot('lost', { workspace: randomUUID() })]);
	harness.listSessions.mockReturnValue([
		{ id: 'a', bot: 'one' },
		{ id: 'b', bot: 'one', delegatedBy: 'main' },
		{ id: 'c', bot: 'one', channelId: 'telegram:1' },
		{ id: 'd', bot: 'away' },
	] as never);
	expect(call<{ bot: Bot; chats: AgentSessionSummary[] }[]>('all').map((item) => [item.bot.id, item.chats.map(({ id }) => id)])).toEqual([
		['one', ['a']],
		['away', ['d']],
	]);
});

it('tells what a bot waits for also when only a background chat of it waits, and not for an archived one', () => {
	botStore().set('bots', [bot('one'), bot('two'), bot('away', { workspace: away })]);
	harness.listSessions.mockReturnValue([
		{ id: 'a', bot: 'one' },
		{ id: 'b', bot: 'one', delegatedBy: 'main', needs: 'Asks: which colour?' },
		{ id: 'c', bot: 'two', needs: 'Asks: delete it?', archived: true },
		{ id: 'd', bot: 'away', channelId: 'telegram:1', needs: 'Asks: send it?' },
	] as never);
	expect(call<{ bot: Bot; chats: AgentSessionSummary[]; needs?: string }[]>('all').map((item) => [item.bot.id, item.chats.length, item.needs])).toEqual([
		['one', 1, 'Asks: which colour?'],
		['two', 1, undefined],
		['away', 0, 'Asks: send it?'],
	]);
});

it('reads and forgets what a bot of the open workspace remembers, and of no other', async () => {
	const remembered = memoryFor(botMemory(resolveWorkspace('default'), 'one'));
	await remembered.remember('The shop opens at nine.');
	const [entry, ...others] = await call<Promise<MemoryEntry[]>>('memories', 'one');
	expect(entry.fact).toBe('The shop opens at nine.');
	expect(others).toEqual([]);
	await call('forget', 'one', entry.id);
	expect(await call('memories', 'one')).toEqual([]);

	expect(() => call('memories', 'away')).toThrow('Bot not found.');
	await expect(call('forget', 'away', entry.id)).rejects.toThrow('Bot not found.');
	await expect(call('openMemory', 'away')).rejects.toThrow('Bot not found.');
	await dropMemory(botMemory(resolveWorkspace('default'), 'one').memory);
});

it('shows the board of the open workspace, newest first, and takes notes off no other', () => {
	const note = (id: string, workspace: string): BoardNote => ({ id, workspace, from: 'main', text: id, at: '', bots: [], chain: [], reads: {} });
	saveNotes([note('first', 'default'), note('theirs', away), note('second', 'default')]);
	expect(call<BoardNote[]>('board').map(({ id }) => id)).toEqual(['second', 'first']);
	call('unpost', 'theirs');
	call('unpost', 'first');
	expect(call<BoardNote[]>('board').map(({ id }) => id)).toEqual(['second']);
	expect(withinWorkspace(away, () => call<BoardNote[]>('board')).map(({ id }) => id)).toEqual(['theirs']);
});
