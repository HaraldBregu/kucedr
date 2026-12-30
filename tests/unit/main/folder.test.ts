import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { infoFile } from '../../../src/main/agent/session/session_info_file';
import { pendingBots } from '../../../src/main/agent/session/session_pending_bots';
import { announce } from '../../../src/main/announce';
import { botStore } from '../../../src/main/bots/store';
import { channelStore } from '../../../src/main/channels/store';
import { sessionFolder } from '../../../src/main/folder';
import { getTaskState, setTaskState } from '../../../src/main/tasks/tasks_store';
import { resolveWorkspace } from '../../../src/main/workspaces/resolve';
import { withinWorkspace } from '../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../src/main/workspaces/write';
import { AgentChannels } from '../../../src/shared/ipc_channels_definitions';

const SHOP = '11111111-1111-4111-8111-111111111111';
const CHAT = '33333333-3333-4333-8333-333333333333';
const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;
const at = (...names: string[]): string => path.join(folder, ...names);

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-folder-')));
	process.env.KUCEDR_E2E_DATA_ROOT = at('data');
	for (const name of ['shop', 'bot', 'task', 'data/workspace']) mkdirSync(at(name), { recursive: true });
	writeWorkspaces([{ id: SHOP, name: 'Shop', folder: at('shop') }]);
	botStore().set('bots', []);
	pendingBots.set(CHAT, 'ada');
});

afterEach(() => {
	pendingBots.clear();
	channelStore().set('channels', {});
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

const bot = (change: object = {}): void => botStore().set('bots', [{ id: 'ada', name: 'Ada', ...change } as never]);
const task = (change: object = {}): void =>
	setTaskState({ ...getTaskState(), schedules: [{ id: 't1', name: 'Nightly', prompt: 'x', sessionIds: ['run-1'], createdAt: '', updatedAt: '', ...change }] });

it('is the folder of the workspace for a chat of the assistant and before a chat exists', () => {
	expect(withinWorkspace(SHOP, () => sessionFolder(CHAT))).toBe(at('shop'));
	expect(sessionFolder(CHAT)).toBe(at('data', 'workspace'));
	expect(sessionFolder('')).toBe(at('data', 'workspace'));
});

it('is the own folder of a bot, or the one of the workspace it belongs to', () => {
	bot({ workspace: SHOP, folder: at('bot') });
	expect(sessionFolder(CHAT)).toBe(at('bot'));
	bot({ workspace: SHOP });
	expect(sessionFolder(CHAT)).toBe(at('shop'));
	bot();
	expect(withinWorkspace(SHOP, () => sessionFolder(CHAT))).toBe(at('data', 'workspace'));
});

it('is the own folder of a background task for its runs, or the one of its workspace', () => {
	task({ folder: at('task'), workspaceId: SHOP });
	expect(withinWorkspace(SHOP, () => sessionFolder('run-1'))).toBe(at('task'));
	expect(withinWorkspace(SHOP, () => sessionFolder('run-2'))).toBe(at('shop'));
	task({ workspaceId: SHOP });
	expect(withinWorkspace(SHOP, () => sessionFolder('run-1'))).toBe(at('shop'));
});

it('is the folder of the workspace a chat from a chat app works in, not the one of the window', () => {
	const phone = { enabled: true, links: {}, seen: [], chats: { [CHAT]: '1' }, workspace: SHOP };
	const { sessions } = resolveWorkspace('default');
	mkdirSync(path.dirname(infoFile(sessions, CHAT)), { recursive: true });
	writeFileSync(infoFile(sessions, CHAT), JSON.stringify({ type: 'main', workspace: SHOP }));
	channelStore().set('channels', { phone: { ...phone, session: CHAT } });
	expect(sessionFolder(CHAT)).toBe(at('shop'));
	channelStore().set('channels', { phone: { ...phone, session: CHAT, workspace: undefined } });
	expect(withinWorkspace(SHOP, () => sessionFolder(CHAT))).toBe(at('data', 'workspace'));

	channelStore().set('channels', { phone: { ...phone, session: 'another', workspace: undefined } });
	expect(sessionFolder(CHAT)).toBe(at('shop'));
	channelStore().set('channels', { phone: { ...phone, session: 'another' } });
	rmSync(infoFile(sessions, CHAT));
	expect(withinWorkspace(SHOP, () => sessionFolder(CHAT))).toBe(at('data', 'workspace'));
});

it('is none when the folder is not found', () => {
	bot({ workspace: SHOP, folder: at('gone') });
	expect(sessionFolder(CHAT)).toBeUndefined();
	rmSync(at('shop'), { recursive: true });
	expect(withinWorkspace(SHOP, () => sessionFolder(''))).toBeUndefined();
});

it('tells every window once that a run started where no window asked for it, and then of each step', () => {
	const broadcastToWindows = jest.fn();
	const told = announce({ broadcastToWindows } as never, CHAT, SHOP);
	expect(broadcastToWindows).not.toHaveBeenCalled();
	const events = [{ type: 'text_delta', delta: 'a' }, { type: 'text_delta', delta: 'b' }];
	for (const event of events) told(event as never);
	expect(broadcastToWindows.mock.calls).toEqual([
		[AgentChannels.runStarted, { sessionId: CHAT, workspaceId: SHOP }],
		[AgentChannels.response, events[0]],
		[AgentChannels.response, events[1]],
	]);
});
