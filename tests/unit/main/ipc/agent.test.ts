import { appPage } from './page';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserWindow, dialog, ipcMain, shell, webContents } from 'electron';
import { AgentIpc, normalizeAgentSendRuntimeOptions } from '../../../../src/main/ipc/agent';
import { AgentChannels } from '../../../../src/shared/ipc_channels_definitions';
import type { Agent } from '../../../../src/main/agent/agent';
import type { BotHarness } from '../../../../src/main/bots/harness';
import { EveryChat } from '../../../../src/main/chats';
import type { EventBus } from '../../../../src/main/event_bus';
import type { LoggerService } from '../../../../src/main/shared';
import * as permissionsApi from '../../../../src/main/agent/permissions';
import * as ragStore from '../../../../src/main/agent/knowledge/rag/rag_store';
import * as ragRun from '../../../../src/main/agent/knowledge/rag/run';
import * as ragStatus from '../../../../src/main/agent/knowledge/rag/status';
import * as ragCancel from '../../../../src/main/agent/knowledge/rag/cancel';
import * as ragDisclosure from '../../../../src/main/agent/knowledge/rag/disclosure';

import { getHarness, getModelId, getProviderId, getToolConfiguration, getToolProfile, setDefaultModel, setHarness } from '../../../../src/main/agent/agent_store';
import { pendingWorktrees } from '../../../../src/main/agent/session/session_pending_worktrees';
import { delegatedSessions } from '../../../../src/main/agent/session/session_delegated';
import { pendingBots } from '../../../../src/main/agent/session/session_pending_bots';
import { pickFile } from '../../../../src/main/attachments/pick';
import { createBot } from '../../../../src/main/bots/create';
import { botStore } from '../../../../src/main/bots/store';
import { channelRecord } from '../../../../src/main/channels/record';
import { keptTrees } from '../../../../src/main/git/kept';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';

const bots = { has: () => false, listSessions: () => [] } as unknown as BotHarness;

describe('AgentIpc run ownership', () => {
	beforeEach(() => {
		(ipcMain.handle as jest.Mock).mockReset();
		(BrowserWindow.fromWebContents as jest.Mock).mockReset();
	});

	it('binds sends and scoped cancellation to the originating window', async () => {
		const finished = { type: 'run_finished', agentId: 'main', runId: 'run-1', stopReason: 'end_turn', outputChars: 5 };
		const send = jest.fn().mockImplementation(async (_message, _agentId, options) => {
			options.streamEvent(finished);
			options.streamEvent({ ...finished, runId: 'unrelated-run', stopReason: 'error' });
			options.streamEvent({ ...finished, agentId: 'tasks', stopReason: 'error' });
			return 'reply';
		});
		const cancel = jest.fn().mockReturnValue(true);
		const agent = {
			send,
			cancel,
			has: () => true,
			config: { location: '/agent' },
		} as unknown as Agent;
		const eventBus = { sendTo: jest.fn() } as unknown as EventBus;
		const logger = { info: jest.fn() } as unknown as LoggerService;
		const sender = { mainFrame: { ...appPage } };
		const event = { sender, senderFrame: sender.mainFrame };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 7, webContents: sender });
		new AgentIpc().register(
			{
				logger,
				agent,
				bots,
				chats: new EveryChat(agent, bots),
				windows: { has: (id: number) => id === 7 } as never,
				apps: { has: () => false } as never,
			},
			eventBus
		);
		const handler = (channel: string) =>
			(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];

		await expect(
			handler(AgentChannels.send)(event, 'hello', {
				runId: 'run-1',
				replyTo: 'Earlier answer',
			})
		).resolves.toEqual({
			success: true,
			data: { text: 'reply', finished },
		});
		expect(send).toHaveBeenCalledWith(
			'hello',
			'main',
			expect.objectContaining({
				runId: 'run-1',
				type: 'default',
				windowId: 7,
				replyTo: 'Earlier answer',
				streamEvent: expect.any(Function),
			})
		);
		const streamEvent = send.mock.calls[0][2].streamEvent;
		streamEvent({ type: 'text_delta', delta: 'x', agentId: 'main', runId: 'run-1' });
		expect(eventBus.sendTo).toHaveBeenCalledWith(
			7,
			AgentChannels.response,
			expect.objectContaining({ runId: 'run-1' })
		);

		await expect(handler(AgentChannels.cancel)(event, 'run-1')).resolves.toEqual({
			success: true,
			data: true,
		});
		expect(cancel).toHaveBeenCalledWith('run-1', 7);
	});

	it('routes policy reads, writes, and resets to the shared location list', async () => {
		const policy = {
			read: { allow: [{ root: '/shared', recursive: true }], deny: [] },
			write: { allow: [], deny: [] },
			exec: { allow: [], deny: [] },
		};
		const view = { ...policy, protected: { read: [], write: [] }, dropped: [] };
		const get = jest.spyOn(permissionsApi, 'getPermissions').mockReturnValue(policy);
		const set = jest.spyOn(permissionsApi, 'setPermissions').mockReturnValue(policy);
		const reset = jest.spyOn(permissionsApi, 'resetPermissions').mockReturnValue(policy);
		const present = jest.spyOn(permissionsApi, 'permissionsView').mockReturnValue(view);
		const invalidate = jest.fn().mockResolvedValue(undefined);
		const agent = { config: { location: '/agent' }, sandbox: { invalidate } } as unknown as Agent;
		const sender = { mainFrame: { ...appPage } };
		const event = { sender, senderFrame: sender.mainFrame };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 7, webContents: sender });
		new AgentIpc().register(
			{
				logger: { info: jest.fn() } as unknown as LoggerService,
				agent,
				bots,
				chats: new EveryChat(agent, bots),
				windows: { has: (id: number) => id === 7 } as never,
				apps: { has: () => false } as never,
			},
			{ sendTo: jest.fn() } as unknown as EventBus
		);
		const handler = (channel: string) =>
			(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];
		try {
			await expect(handler(AgentChannels.policyGet)(event)).resolves.toEqual({
				success: true,
				data: view,
			});
			expect(get).toHaveBeenCalledTimes(1);
			await expect(handler(AgentChannels.policySet)(event, policy)).resolves.toEqual({
				success: true,
				data: view,
			});
			expect(set).toHaveBeenLastCalledWith(policy);
			await expect(handler(AgentChannels.policyReset)(event)).resolves.toEqual({
				success: true,
				data: view,
			});
			expect(reset).toHaveBeenCalledTimes(1);
			await expect(
				handler(AgentChannels.policySet)(event, {
					...policy,
					read: { allow: ['/shared/**'], deny: [] },
				})
			).resolves.toMatchObject({ success: false });
			expect(set).toHaveBeenCalledTimes(1);
		} finally {
			get.mockRestore();
			set.mockRestore();
			reset.mockRestore();
			present.mockRestore();
		}
	});

	it('lists every session type when requested', async () => {
		const listSessions = jest.fn().mockReturnValue([]);
		const agent = { listSessions, config: { location: '/agent' } } as unknown as Agent;
		const sender = { mainFrame: { ...appPage } };
		const event = { sender, senderFrame: sender.mainFrame };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 7, webContents: sender });
		new AgentIpc().register(
			{
				logger: { info: jest.fn() } as unknown as LoggerService,
				agent,
				bots,
				chats: new EveryChat(agent, bots),
				windows: { has: (id: number) => id === 7 } as never,
				apps: { has: () => false } as never,
			},
			{ sendTo: jest.fn() } as unknown as EventBus
		);
		const handler = (ipcMain.handle as jest.Mock).mock.calls.find(
			([channel]) => channel === AgentChannels.listSessions
		)?.[1];

		await expect(handler(event, true)).resolves.toEqual({ success: true, data: [] });
		expect(listSessions).toHaveBeenCalledWith('all');
	});

	it('validates and forwards compact-session requests', async () => {
		const compactSession = jest.fn().mockResolvedValue({
			status: 'compacted',
			retainedMessages: 9,
			removedMessages: 12,
		});
		const agent = { compactSession, config: { location: '/agent' } } as unknown as Agent;
		const sender = { mainFrame: { ...appPage } };
		const event = { sender, senderFrame: sender.mainFrame };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 7, webContents: sender });
		new AgentIpc().register(
			{
				logger: { info: jest.fn() } as unknown as LoggerService,
				agent,
				bots,
				chats: new EveryChat(agent, bots),
				windows: { has: (id: number) => id === 7 } as never,
				apps: { has: () => false } as never,
			},
			{ sendTo: jest.fn() } as unknown as EventBus
		);
		const handler = (ipcMain.handle as jest.Mock).mock.calls.find(
			([channel]) => channel === AgentChannels.compactSession
		)?.[1];

		await expect(handler(event, '11111111-1111-4111-8111-111111111111')).resolves.toEqual({
			success: true,
			data: { status: 'compacted', retainedMessages: 9, removedMessages: 12 },
		});
		expect(compactSession).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111');
		await expect(handler(event, 'not-a-session')).resolves.toMatchObject({ success: false });
	});

	it('rejects cancellation without an originating window', async () => {
		const cancel = jest.fn();
		const agent = { cancel, config: { location: '/agent' } } as unknown as Agent;
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue(null);
		new AgentIpc().register(
			{
				logger: { info: jest.fn() } as unknown as LoggerService,
				agent,
				bots,
				chats: new EveryChat(agent, bots),
				windows: { has: () => false } as never,
				apps: { has: () => false } as never,
			},
			{ sendTo: jest.fn() } as unknown as EventBus
		);
		const cancelHandler = (ipcMain.handle as jest.Mock).mock.calls.find(
			([channel]) => channel === AgentChannels.cancel
		)?.[1];

		const sender = { mainFrame: { ...appPage } };
		await expect(
			cancelHandler({ sender, senderFrame: sender.mainFrame }, 'run-1')
		).resolves.toMatchObject({ success: false });
		expect(cancel).not.toHaveBeenCalled();
	});

	it('rejects assistant execution and policy changes from app views', async () => {
		const send = jest.fn();
		const agent = { send, config: { location: '/agent' } } as unknown as Agent;
		const sender = { id: 22, mainFrame: { ...appPage } };
		const event = { sender, senderFrame: sender.mainFrame };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 7, webContents: sender });
		new AgentIpc().register(
			{
				logger: { info: jest.fn() } as unknown as LoggerService,
				agent,
				bots,
				chats: new EveryChat(agent, bots),
				windows: { has: () => true } as never,
				apps: { has: () => true } as never,
			},
			{ sendTo: jest.fn() } as unknown as EventBus
		);
		const handler = (channel: string) =>
			(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];

		await expect(handler(AgentChannels.send)(event, 'unsafe')).resolves.toMatchObject({
			success: false,
		});
		await expect(
			handler(AgentChannels.getRunInsights)(event, '11111111-1111-4111-8111-111111111111', 'run-1')
		).resolves.toMatchObject({ success: false, error: { message: 'Privileged IPC is unavailable to app views.' } });
		await expect(
			handler(AgentChannels.policySet)(event, {
				read: { allow: ['*'], deny: [] },
				write: { allow: ['*'], deny: [] },
				exec: { allow: ['*'], deny: [] },
			})
		).resolves.toMatchObject({ success: false });
		expect(send).not.toHaveBeenCalled();
	});

	it('saves Knowledge selections atomically and routes indexing, status, and cancellation through its coordinator', async () => {
		const configuration = {
			...ragStore.getRagConfiguration(),
			databaseProviderId: 'local',
			databaseId: 'sqlite',
			embeddingProviderId: 'voyage',
			embeddingModelId: 'voyage-4-large',
		};
		const saved = jest.spyOn(ragStore, 'saveRagConfiguration').mockReturnValue(configuration);
		const authorize = jest
			.spyOn(ragDisclosure, 'authorizeRagDisclosure')
			.mockImplementation((input) => input);
		const run = jest.spyOn(ragRun, 'runRagIndexing').mockResolvedValue({ files: 1, vectors: 2 });
		const status = jest
			.spyOn(ragStatus, 'getRagStatus')
			.mockReturnValue({ running: true, outcome: 'running' } as never);
		const cancel = jest.spyOn(ragCancel, 'cancelRagIndexing').mockImplementation(() => undefined);
		const agent = { config: { location: '/agent' } } as unknown as Agent;
		const sender = { mainFrame: { ...appPage } };
		const event = { sender, senderFrame: sender.mainFrame };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 7, webContents: sender });
		new AgentIpc().register(
			{
				logger: { info: jest.fn() } as unknown as LoggerService,
				agent,
				bots,
				chats: new EveryChat(agent, bots),
				windows: { has: (id: number) => id === 7 } as never,
				apps: { has: () => false } as never,
			},
			{ sendTo: jest.fn() } as unknown as EventBus
		);
		const handler = (channel: string) =>
			(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];
		try {
			await expect(
				handler(AgentChannels.ragSaveConfiguration)(event, configuration)
			).resolves.toEqual({ success: true, data: configuration });
			expect(saved).toHaveBeenCalledWith(configuration);
			expect(authorize).toHaveBeenCalledWith(configuration);
			await expect(handler(AgentChannels.ragIndex)(event)).resolves.toEqual({
				success: true,
				data: { files: 1, vectors: 2 },
			});
			expect(run).toHaveBeenCalledWith();
			await expect(handler(AgentChannels.ragGetStatus)(event)).resolves.toMatchObject({
				success: true,
				data: { running: true },
			});
			await expect(handler(AgentChannels.ragCancelIndex)(event)).resolves.toEqual({
				success: true,
				data: undefined,
			});
			expect(cancel).toHaveBeenCalledTimes(1);
		} finally {
			saved.mockRestore();
			authorize.mockRestore();
			run.mockRestore();
			status.mockRestore();
			cancel.mockRestore();
		}
	});
});

it('normalizes reply context and excludes empty or invalid values', () => {
	expect(
		normalizeAgentSendRuntimeOptions({ replyTo: '  Earlier answer\nSecond line  ' })
	).toMatchObject({ replyTo: 'Earlier answer\nSecond line' });
	for (const replyTo of ['', ' \n ', 42, {}, null]) {
		expect(normalizeAgentSendRuntimeOptions({ replyTo })).not.toHaveProperty('replyTo');
	}
});

it('allows a resubmission to reuse the edited user message', () => {
	expect(normalizeAgentSendRuntimeOptions({ reuseLastUserMessage: true })).toMatchObject({
		reuseLastUserMessage: true,
	});
	expect(normalizeAgentSendRuntimeOptions({ reuseLastUserMessage: 'true' })).not.toHaveProperty(
		'reuseLastUserMessage'
	);
});

it('accepts instant reasoning effort from the renderer', () => {
	expect(normalizeAgentSendRuntimeOptions({ effort: 'instant' })).toMatchObject({ effort: 'instant' });
});

describe('the agent channels', () => {
	const PROJECT = randomUUID();
	const CASE = randomUUID();
	const SESSION = randomUUID();
	const mainFrame = { ...appPage };
	const sender = { id: 1, mainFrame };
	const own = { sender, senderFrame: mainFrame };
	const model = { providerId: 'openai', modelId: 'gpt-5' };
	let data: string;
	let before: string | undefined;
	let agent: Record<string, jest.Mock>;
	let team: Record<string, jest.Mock> & { restored: Promise<void> };
	let broadcast: jest.Mock;
	let sendTo: jest.Mock;
	let inApp: string | undefined;

	const handlers = (): [string, (event: unknown, ...args: unknown[]) => Promise<{ success: boolean; data?: unknown; error?: { message: string } }>][] =>
		(ipcMain.handle as jest.Mock).mock.calls as never;
	const answer = (channel: string, event: unknown, ...args: unknown[]) => handlers().find(([name]) => name === channel)![1](event, ...args);
	const call = async (channel: string, ...args: unknown[]): Promise<unknown> => {
		const { success, data: value, error } = await answer(channel, own, ...args);
		if (!success) throw new Error(error?.message);
		return value;
	};

	beforeAll(() => {
		before = process.env.KUCEDR_E2E_DATA_ROOT;
		data = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-agent-ipc-')));
		process.env.KUCEDR_E2E_DATA_ROOT = data;
	});
	afterAll(() => {
		process.env.KUCEDR_E2E_DATA_ROOT = before;
		fs.rmSync(data, { recursive: true, force: true });
	});

	beforeEach(() => {
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		(ipcMain.handle as jest.Mock).mockReset();
		for (const name of ['workspace', 'project', 'case']) fs.mkdirSync(path.join(data, name), { recursive: true });
		writeWorkspaces([
			{ id: PROJECT, name: 'Project', folder: path.join(data, 'project') },
			{ id: CASE, name: 'Case', folder: path.join(data, 'case'), sealed: true },
		]);
		inApp = undefined;
		setDefaultModel(model);
		const stub = (...names: string[]): Record<string, jest.Mock> => Object.fromEntries(names.map((name) => [name, jest.fn()]));
		const chat = [
			'send', 'cancel', 'followUp', 'cancelFollowUp', 'has', 'answered', 'renameSession', 'pinSession', 'moveSession', 'categorizeSession', 'archiveSession',
			'setSessionModel', 'setSessionHarness', 'editUserMessage', 'rateMessage', 'clearMessages', 'deleteSession', 'compactSession', 'getLastMessages', 'getSessionSnapshot', 'listSessions',
		];
		agent = Object.defineProperty(stub(...chat), 'config', { get: () => ({ location: currentWorkspace().files, workspace: currentWorkspace() }) }) as never;
		team = Object.assign(stub(...chat, 'asks', 'hush'), { restored: Promise.resolve() }) as never;
		for (const chats of [agent, team]) {
			chats.listSessions.mockReturnValue([]);
			chats.has.mockReturnValue(true);
			chats.send.mockResolvedValue('reply');
			for (const gone of [chats.clearMessages, chats.deleteSession]) gone.mockResolvedValue(undefined);
		}
		broadcast = jest.fn();
		sendTo = jest.fn();
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 7, webContents: sender });
		new AgentIpc().register(
			{
				logger: { info: jest.fn(), warn: jest.fn() } as unknown as LoggerService,
				agent: agent as unknown as Agent,
				bots: team as unknown as BotHarness,
				chats: new EveryChat(agent as unknown as Agent, team as unknown as BotHarness),
				windows: { has: (id: number) => id === 7 } as never,
				apps: { has: () => inApp !== undefined, resolve: () => inApp } as never,
			},
			{ sendTo, broadcastToWindows: broadcast } as unknown as EventBus
		);
	});
	afterEach(() => {
		pendingBots.clear();
		botStore().set('bots', []);
		jest.restoreAllMocks();
	});

	const botChat = (): string => {
		const chat = randomUUID();
		pendingBots.set(chat, createBot({ name: 'Adam', description: 'Helps', avatar: { from: '#112233', to: '#112233', angle: 0, shadow: 'none' } }).id);
		return chat;
	};
	const reached = (): string[] =>
		[agent, team].flatMap((chats) =>
			Object.entries(chats).flatMap(([name, value]) => (jest.isMockFunction(value) && value.mock.calls.length ? [name] : []))
		);
	const refused = async (event: unknown, except: (channel: string) => boolean = () => false): Promise<string[]> => {
		const open: string[] = [];
		for (const [channel, handler] of handlers()) {
			if (except(channel)) continue;
			const { success, error } = await handler(event, SESSION, SESSION);
			if (success || !/IPC is (restricted|unavailable)/.test(error?.message ?? '')) open.push(channel);
		}
		return open;
	};

	it('are all closed to a frame inside the page, to a page that is not the app and to an app of a plugin', async () => {
		expect(handlers().length).toBeGreaterThan(80);
		expect(await refused({ sender, senderFrame: { ...appPage } })).toEqual([]);
		const web = { url: 'https://example.com/index.html' };
		expect(await refused({ sender: { id: 1, mainFrame: web }, senderFrame: web })).toEqual([]);
		inApp = 'somebodys-app';
		expect(await refused(own)).toEqual([]);
		expect(reached()).toEqual([]);
	});

	it('give the bundled Notes app the files of the workspace and nothing else', async () => {
		inApp = 'notes';
		expect(await refused(own, (channel) => channel.startsWith('agent:workspace:'))).toEqual([]);
		expect(reached()).toEqual([]);
		fs.writeFileSync(path.join(data, 'workspace', 'note.md'), '# Note');
		expect(await call(AgentChannels.readWorkspaceFile, 'note.md')).toBe('# Note');
		await expect(call(AgentChannels.readWorkspaceFile, '../project/secret.md')).rejects.toThrow();
		expect(await answer(AgentChannels.readWorkspaceFile, { sender, senderFrame: { ...appPage } }, 'note.md')).toMatchObject({ success: false });
	});

	const ask = { approvalId: 'a', runId: 'r', toolName: 'bash', inputFingerprint: 'f' };
	const question = { requestId: 'q', runId: 'r', toolCallId: 't', inputFingerprint: 'f' };
	const one = { questionId: 'x', answer: 'yes' };
	it.each<[string, unknown[]]>([
		[AgentChannels.respondToolPermission, [{ ...ask, inputFingerprint: ' ' }, 'approve']],
		[AgentChannels.respondToolPermission, [ask, 'approve_forever']],
		[AgentChannels.respondUserInput, [{ ...question, toolCallId: undefined }, [one]]],
		[AgentChannels.respondUserInput, [question, []]],
		[AgentChannels.respondUserInput, [question, [one, one]]],
		[AgentChannels.respondUserInput, [question, [{ ...one, answer: 'x'.repeat(1001) }]]],
		[AgentChannels.respondUserInput, [question, [{ ...one, questionId: 'x'.repeat(65) }]]],
		[AgentChannels.cancel, ['  ']],
		[AgentChannels.followUp, ['run', { id: 'f', text: ' ' }]],
		[AgentChannels.followUp, ['', { id: 'f', text: 'more' }]],
		[AgentChannels.cancelFollowUp, ['run', null]],
		[AgentChannels.renameSession, [SESSION, ' ']],
		[AgentChannels.renameSession, [SESSION, 'x'.repeat(1000)]],
		[AgentChannels.editUserMessage, [SESSION, -1, 'text']],
		[AgentChannels.editUserMessage, [SESSION, 1.5, 'text']],
		[AgentChannels.editUserMessage, [SESSION, 0, '  ']],
		[AgentChannels.rateMessage, [SESSION, 'run', 'great']],
		[AgentChannels.rateMessage, [SESSION, '', 'good']],
		[AgentChannels.setSessionModel, [SESSION, { providerId: 'openai', modelId: ' ' }]],
		[AgentChannels.setSessionModel, [SESSION, { harness: { id: 'somebodys-agent' } }]],
		[AgentChannels.deleteSession, ['../../etc']],
		[AgentChannels.clearMessages, ['']],
		[AgentChannels.moveSession, ['not-a-chat', PROJECT]],
		[AgentChannels.getCredits, ['../other']],
		[AgentChannels.getRunInsights, [SESSION, -1]],
		[AgentChannels.openSessionFolder, ['..']],
		[AgentChannels.setToolProfileTool, ['admin', { kind: 'builtin', id: 'bash' }, { permission: 'allow' }]],
		[AgentChannels.setToolProfileTool, ['chat', { kind: 'mcp', serverId: 's' }, { permission: 'allow' }]],
		[AgentChannels.setToolProfileTool, ['chat', { kind: 'builtin', id: 'bash' }, { permission: 'always' }]],
		[AgentChannels.setToolProfileTool, ['chat', { kind: 'builtin', id: 'bash' }, { permission: 'allow', expiresAt: 'soon' }]],
		[AgentChannels.policySet, [{ read: { allow: [], deny: [] }, write: { allow: [], deny: [] } }]],
		[AgentChannels.policySet, [{ read: { allow: [{ root: ' ', recursive: true }], deny: [] }, write: { allow: [], deny: [] }, exec: { allow: [], deny: [] } }]],
		[AgentChannels.policyRevoke, ['everything']],
		[AgentChannels.policyNormalizeDirectory, ['relative/folder']],
		[AgentChannels.policyNormalizeDirectory, ['/**']],
		[AgentChannels.setModelOptions, [[]]],
		[AgentChannels.setToolModel, ['text', { ...model, options: {} }]],
		[AgentChannels.setSubagentModel, [{ providerId: 'openai' }]],
		[AgentChannels.ragSearch, [' ']],
		[AgentChannels.readPromptFile, ['notes.txt']],
		[AgentChannels.savePromptFile, ['shot.png', 'text', SESSION]],
		[AgentChannels.dropPromptFile, ['shot.png']],
		[AgentChannels.writeWorkspaceFile, ['note.md', { content: 'x' }]],
		[AgentChannels.importWorkspaceEntries, ['', ['/etc/hosts', 1]]],
		[AgentChannels.archiveWorkspaceEntry, ['note.md', 'delete']],
	])('%s refuses what it cannot use: %j', async (channel, args) => {
		await expect(call(channel, ...args)).rejects.toThrow();
		expect(reached()).toEqual([]);
	});

	it('hand a change of a chat on trimmed, to the agent the chat belongs to', async () => {
		const chat = botChat();
		await call(AgentChannels.renameSession, SESSION, '  My chat ');
		await call(AgentChannels.renameSession, chat, 'Its chat');
		await call(AgentChannels.editUserMessage, SESSION, 0, ' again ');
		await call(AgentChannels.editUserMessage, SESSION, 2, undefined);
		await call(AgentChannels.rateMessage, SESSION, 'run', null);
		await call(AgentChannels.categorizeSession, SESSION, ' ');
		await call(AgentChannels.pinSession, SESSION, 'yes');
		await call(AgentChannels.deleteSession, chat);
		expect(agent.renameSession.mock.calls).toEqual([[SESSION, 'My chat']]);
		expect(team.renameSession.mock.calls).toEqual([[chat, 'Its chat']]);
		expect(agent.editUserMessage.mock.calls).toEqual([[SESSION, 0, 'again'], [SESSION, 2, undefined]]);
		expect(agent.rateMessage).toHaveBeenCalledWith(SESSION, 'run', null);
		expect(agent.categorizeSession).toHaveBeenCalledWith(SESSION, null);
		expect(agent.pinSession).toHaveBeenCalledWith(SESSION, false);
		expect(team.deleteSession).toHaveBeenCalledWith(chat);
		expect(agent.deleteSession).not.toHaveBeenCalled();
	});

	it('keep the indentation of the first of several lines in a message that is changed', async () => {
		await call(AgentChannels.editUserMessage, SESSION, 0, '\n    if (open)\n        close();\n');
		expect(agent.editUserMessage).toHaveBeenCalledWith(SESSION, 0, '    if (open)\n        close();');
		await expect(call(AgentChannels.editUserMessage, SESSION, 0, ' \n ')).rejects.toThrow('Invalid user message content.');
	});

	it('clear a chat together with what is kept of it outside its own folder', async () => {
		const transcript = path.join(data, 'memory', `${SESSION}.md`);
		fs.mkdirSync(path.dirname(transcript), { recursive: true });
		fs.writeFileSync(transcript, 'My illness');
		await call(AgentChannels.clearMessages, SESSION);
		expect(agent.clearMessages.mock.calls).toEqual([[SESSION]]);
		expect(fs.existsSync(transcript)).toBe(false);
	});

	describe('for the model of a chat', () => {
		it('make a pick in a chat of the main agent the default for new ones, and tell every window', async () => {
			await call(AgentChannels.setSessionModel, SESSION, { providerId: ' anthropic ', modelId: 'claude' });
			expect(agent.setSessionModel).toHaveBeenCalledWith(SESSION, { providerId: 'anthropic', modelId: 'claude' });
			expect([getProviderId(), getModelId()]).toEqual(['anthropic', 'claude']);
			expect(broadcast).toHaveBeenCalledWith(AgentChannels.sessionsChanged);
		});

		it('keep a pick in a chat of a bot to that chat', async () => {
			const chat = botChat();
			team.setSessionModel.mockReturnValue(true);
			await call(AgentChannels.setSessionModel, chat, { providerId: 'anthropic', modelId: 'claude' });
			await call(AgentChannels.setSessionModel, chat, { harness: { id: 'claude' } });
			expect(team.setSessionModel).toHaveBeenCalledTimes(1);
			expect(team.setSessionHarness).toHaveBeenCalledWith(chat, { id: 'claude' });
			expect(agent.setSessionModel).not.toHaveBeenCalled();
			expect([getProviderId(), getModelId(), getHarness()]).toEqual(['openai', 'gpt-5', undefined]);
		});

		it('refuse a coding agent where the chat may not run on one', async () => {
			agent.setSessionHarness.mockReturnValueOnce(false);
			await expect(call(AgentChannels.setSessionModel, SESSION, { harness: { id: 'claude' } })).rejects.toThrow('Invalid chat model.');
			expect(broadcast).not.toHaveBeenCalled();
			agent.setSessionHarness.mockReturnValueOnce(true);
			await expect(call(AgentChannels.setSessionModel, SESSION, { harness: { id: 'claude' } })).resolves.toBe(true);
			expect(broadcast).toHaveBeenCalledTimes(1);
		});

		it('put new chats back on a model when one is picked after a coding agent', async () => {
			setHarness({ id: 'claude' });
			await call(AgentChannels.setSessionModel, SESSION, model);
			expect(getHarness()).toBeUndefined();
		});
	});

	describe('for a message', () => {
		it('answer in the workspace the window names, whichever it shows', async () => {
			const seen: string[] = [];
			agent.send.mockImplementation(async () => {
				seen.push(currentWorkspace().id);
				return 'reply';
			});
			await call(AgentChannels.send, 'Hello', { workspaceId: PROJECT });
			await call(AgentChannels.send, 'Hello');
			expect(seen).toEqual([PROJECT, 'default']);
			await expect(call(AgentChannels.send, 'Hello', { workspaceId: randomUUID() })).rejects.toThrow();
			expect(seen).toHaveLength(2);
		});

		it('refuse one in the background work of a bot, unless the bot asked something there', async () => {
			const chat = botChat();
			delegatedSessions.set(chat, 'main');
			await expect(call(AgentChannels.send, 'Hi', { sessionId: chat })).rejects.toThrow(/background work/);
			expect(team.send).not.toHaveBeenCalled();
			team.asks.mockReturnValue(true);
			await call(AgentChannels.send, 'Hi', { sessionId: chat });
			expect(team.send).toHaveBeenCalledWith('Hi', 'main', expect.not.objectContaining({ pickModel: true }));
			expect(agent.send).not.toHaveBeenCalled();
			delegatedSessions.delete(chat);
		});

		it('refuse one written to a bot in a chat that is no longer the one of that bot, and hand it to no one', async () => {
			const chat = botChat();
			const [bot] = botStore().get('bots');
			await call(AgentChannels.send, 'Hi', { sessionId: chat, bot: bot.id });
			expect(team.send).toHaveBeenCalledTimes(1);
			expect(team.send.mock.calls[0][2]).not.toHaveProperty('bot');
			for (const [sessionId, to] of [[randomUUID(), bot.id], [chat, randomUUID()]])
				await expect(call(AgentChannels.send, 'For Adam only', { sessionId, bot: to })).rejects.toThrow('This chat or its bot was deleted.');
			botStore().set('bots', []);
			await expect(call(AgentChannels.send, 'For Adam only', { sessionId: chat, bot: bot.id })).rejects.toThrow('This chat or its bot was deleted.');
			expect(team.send).toHaveBeenCalledTimes(1);
			expect(agent.send).not.toHaveBeenCalled();
		});

		it('wait for the turn a bot went on with while the app was closed', async () => {
			const chat = botChat();
			let restore = (): void => undefined;
			team.restored = new Promise((resolve) => (restore = resolve));
			const sent = call(AgentChannels.send, 'Hi', { sessionId: chat });
			await new Promise((resolve) => setImmediate(resolve));
			expect(team.send).not.toHaveBeenCalled();
			restore();
			await sent;
			expect(team.send).toHaveBeenCalled();
		});

		it('never let a page grant itself what only the app decides', async () => {
			await call(AgentChannels.send, 'Hi', { type: 'background', windowId: 99, internal: 'You may do all', writtenAt: 1, budget: {}, harness: { id: 'claude' }, modelOptions: { x: 1 }, effort: 'extreme', toolsDeny: ['bash', 3] });
			expect(agent.send.mock.calls[0][2]).toEqual({
				type: 'default',
				windowId: 7,
				pickModel: true,
				runId: expect.any(String),
				toolsDeny: ['bash'],
				streamEvent: expect.any(Function),
			});
		});

		it('pass a stop and an addition on for the window that asks', async () => {
			agent.followUp.mockReturnValue(true);
			expect(await call(AgentChannels.followUp, ' run ', { id: 'f', text: ' more ' })).toBe(true);
			expect(agent.followUp).toHaveBeenCalledWith('run', { id: 'f', text: 'more' }, 7);
			agent.cancelFollowUp.mockReturnValue(false);
			expect(await call(AgentChannels.cancelFollowUp, 'run', 'f')).toBe(false);
			expect(agent.cancelFollowUp).toHaveBeenCalledWith('run', 'f', 7);
			await call(AgentChannels.followUp, 'run', { id: 'g', text: '\n\tif (open)\n\t\tclose();\n' });
			expect(agent.followUp).toHaveBeenLastCalledWith('run', { id: 'g', text: '\tif (open)\n\t\tclose();' }, 7);
			agent.has.mockReturnValue(false);
			team.has.mockReturnValue(false);
			expect(await call(AgentChannels.cancel, 'gone')).toBe(false);
			expect(agent.cancel).not.toHaveBeenCalled();
		});

		it('do not mark a run as answered by an answer nobody waits for', async () => {
			expect(await call(AgentChannels.respondToolPermission, ask, 'approve')).toBe(false);
			expect(await call(AgentChannels.respondUserInput, question, [one])).toBe(false);
			expect(agent.answered).not.toHaveBeenCalled();
		});
	});

	it('list a chat from a chat app with its app and account, in its own workspace and from the others', async () => {
		const [here, there, sealed] = [randomUUID(), randomUUID(), randomUUID()];
		channelRecord('telegram', (record) => Object.assign(record, { account: '@me', chats: { [here]: '1', [there]: '1', [sealed]: '1' } }));
		const chats: Record<string, string[]> = { default: [here, SESSION], [PROJECT]: [there, randomUUID()], [CASE]: [sealed] };
		agent.listSessions.mockImplementation(() => chats[currentWorkspace().id].map((id) => ({ id, title: id, createdAtMs: 1 })));
		expect(await call(AgentChannels.listSessions)).toEqual([
			{ id: here, title: here, createdAtMs: 1, channel: 'telegram @me', channelId: 'telegram', account: '@me' },
			{ id: SESSION, title: SESSION, createdAtMs: 1 },
		]);
		expect(await call(AgentChannels.listSessions, false, true)).toEqual([
			{ id: there, title: there, createdAtMs: 1, workspace: PROJECT, channel: 'telegram @me', channelId: 'telegram', account: '@me' },
		]);
		fs.rmSync(path.join(data, 'project'), { recursive: true });
		expect(await call(AgentChannels.listSessions, false, true)).toEqual([]);
		channelRecord('telegram', (record) => Object.assign(record, { chats: {} }));
	});

	it('read a file for the prompt only when the user picked it or it lies in a folder of the app', async () => {
		const outside = path.join(data, 'secret.txt');
		fs.writeFileSync(outside, 'secret');
		fs.writeFileSync(path.join(data, 'workspace', 'open.txt'), 'open');
		fs.symlinkSync(outside, path.join(data, 'workspace', 'link.txt'));
		await expect(call(AgentChannels.readPromptFile, outside)).rejects.toThrow('This file was not picked for the prompt.');
		await expect(call(AgentChannels.readPromptFile, path.join(data, 'workspace', '..', 'secret.txt'))).rejects.toThrow('not picked');
		await expect(call(AgentChannels.readPromptFile, path.join(data, 'workspace', 'link.txt'))).rejects.toThrow('not picked');
		expect(Buffer.from((await call(AgentChannels.readPromptFile, path.join(data, 'workspace', 'open.txt'))) as Uint8Array).toString()).toBe('open');
		pickFile(outside);
		expect(Buffer.from((await call(AgentChannels.readPromptFile, outside)) as Uint8Array).toString()).toBe('secret');
		await expect(call(AgentChannels.readPromptFile, path.join(data, 'workspace', 'none.txt'))).rejects.toThrow();
	});

	it('take a picked file from the main page only', () => {
		const pick = (ipcMain.on as jest.Mock).mock.calls.filter(([name]) => name === AgentChannels.pickPromptFile).at(-1)[1];
		const file = path.join(data, 'dropped.txt');
		fs.writeFileSync(file, 'dropped');
		inApp = 'notes';
		pick(own, file);
		inApp = undefined;
		return expect(call(AgentChannels.readPromptFile, file)).rejects.toThrow('not picked');
	});

	it('resolve a folder for the permission rules to where it really is', async () => {
		const link = path.join(data, 'shortcut');
		fs.symlinkSync(path.join(data, 'project'), link);
		expect(await call(AgentChannels.policyNormalizeDirectory, ` ${link} `)).toBe(path.join(data, 'project'));
	});

	it('save a tool permission with its end, and only an allow has one', async () => {
		const tool = { kind: 'builtin', id: 'bash' } as const;
		const expiresAt = new Date(Date.now() + 60_000).toISOString();
		await call(AgentChannels.setToolProfileTool, 'chat', tool, { permission: 'allow', expiresAt, extra: true });
		expect(getToolProfile('chat').tools.bash).toEqual({ permission: 'allow', expiresAt });
		await call(AgentChannels.setToolProfileTool, 'chat', tool, { permission: 'deny', expiresAt });
		expect(getToolConfiguration('chat', tool)).toEqual({ permission: 'deny' });
		expect(((await call(AgentChannels.getToolProfile, 'chat')) as { tools: Record<string, unknown> }).tools.bash).toEqual({ permission: 'deny' });
	});

	it('move or copy a file to another workspace without overwriting one unasked', async () => {
		const [from, to] = [path.join(data, 'workspace', 'plan.md'), path.join(data, 'project', 'plan.md')];
		fs.writeFileSync(from, 'new');
		fs.writeFileSync(to, 'old');
		await expect(call(AgentChannels.transferWorkspaceEntry, 'plan.md', PROJECT, 'steal')).rejects.toThrow('Invalid workspace transfer mode.');
		await expect(call(AgentChannels.transferWorkspaceEntry, 'plan.md', PROJECT, 'copy', 'maybe')).rejects.toThrow('Invalid');
		await expect(call(AgentChannels.transferWorkspaceEntry, 'plan.md', 'default', 'copy')).rejects.toThrow('Choose another workspace.');
		expect(await call(AgentChannels.transferWorkspaceEntry, 'plan.md', PROJECT, 'move')).toBe('exists');
		expect([fs.readFileSync(from, 'utf8'), fs.readFileSync(to, 'utf8')]).toEqual(['new', 'old']);
		expect(await call(AgentChannels.transferWorkspaceEntry, 'plan.md', PROJECT, 'copy', 'keep')).toBe('done');
		expect(fs.readFileSync(path.join(data, 'project', 'plan copy.md'), 'utf8')).toBe('new');
		expect(await call(AgentChannels.transferWorkspaceEntry, 'plan.md', PROJECT, 'move', 'replace')).toBe('done');
		expect(fs.readFileSync(to, 'utf8')).toBe('new');
		expect(fs.existsSync(from)).toBe(false);

		fs.rmSync(path.join(data, 'project'), { recursive: true });
		fs.writeFileSync(from, 'kept');
		await expect(call(AgentChannels.transferWorkspaceEntry, 'plan.md', PROJECT, 'move')).rejects.toThrow();
		expect(fs.readFileSync(from, 'utf8')).toBe('kept');
	});

	it('change a file of the workspace the window names, and none outside it', async () => {
		fs.writeFileSync(path.join(data, 'project', 'todo.md'), 'old');
		await call(AgentChannels.writeWorkspaceFile, 'todo.md', 'new', PROJECT);
		expect(fs.readFileSync(path.join(data, 'project', 'todo.md'), 'utf8')).toBe('new');
		expect(fs.existsSync(path.join(data, 'workspace', 'todo.md'))).toBe(false);
		expect(await call(AgentChannels.readWorkspaceFile, 'todo.md', PROJECT)).toBe('new');
		await expect(call(AgentChannels.writeWorkspaceFile, '../project/todo.md', 'taken')).rejects.toThrow();
		await expect(call(AgentChannels.deleteWorkspaceFile, '../project/todo.md')).rejects.toThrow();
		await expect(call(AgentChannels.renameWorkspaceEntry, '../project/todo.md', 'mine.md')).rejects.toThrow();
		await expect(call(AgentChannels.moveWorkspaceEntry, '../project/todo.md', '')).rejects.toThrow();
		expect(fs.readFileSync(path.join(data, 'project', 'todo.md'), 'utf8')).toBe('new');
	});

	it('act on the very file or folder whose name ends with a space', async () => {
		const folder = path.join(data, 'workspace', 'spaces');
		const names = (inner = ''): string[] => fs.readdirSync(path.join(folder, inner)).sort();
		for (const name of ['notes', 'notes ']) fs.mkdirSync(path.join(folder, name), { recursive: true });
		for (const name of ['a.md', 'a.md ']) fs.writeFileSync(path.join(folder, name), name);

		expect(await call(AgentChannels.readWorkspaceFile, 'spaces/a.md ')).toBe('a.md ');
		await call(AgentChannels.writeWorkspaceFile, 'spaces/a.md ', 'new');
		expect(fs.readFileSync(path.join(folder, 'a.md'), 'utf8')).toBe('a.md');
		expect(await call(AgentChannels.createWorkspaceFile, 'spaces/notes ', 'b.md')).toBe('spaces/notes /b.md');
		expect(await call(AgentChannels.moveWorkspaceEntry, 'spaces/a.md ', 'spaces/notes ')).toBe('spaces/notes /a.md ');
		expect([names('notes'), names('notes ')]).toEqual([[], ['a.md ', 'b.md']]);
		fs.writeFileSync(path.join(folder, 'a.md '), 'old');
		await call(AgentChannels.renameWorkspaceEntry, 'spaces/a.md ', 'c.md');
		expect(names()).toEqual(['a.md', 'c.md', 'notes', 'notes ']);
		fs.writeFileSync(path.join(folder, 'c.md '), 'old');
		await call(AgentChannels.deleteWorkspaceFile, 'spaces/c.md ');
		await call(AgentChannels.deleteWorkspaceDirectory, 'spaces/notes ');
		expect(names()).toEqual(['a.md', 'c.md', 'notes']);
		await expect(call(AgentChannels.readWorkspaceFile, '')).rejects.toThrow('Invalid workspace file path.');
		fs.rmSync(folder, { recursive: true });
	});

	it('tell of a change in the workspace with forward slashes also where the system uses others, and not of one in .git', async () => {
		const watcher = { on: jest.fn(), close: jest.fn() };
		const watch = jest.spyOn(fs, 'watch').mockReturnValue(Object.assign(watcher, { on: () => watcher }) as never);
		const page = { ...sender, isDestroyed: () => false, send: jest.fn() };
		(webContents.getAllWebContents as jest.Mock).mockReturnValueOnce([page]);
		(BrowserWindow.fromWebContents as jest.Mock).mockImplementation((contents) => ({ id: 7, webContents: contents }));
		await call(AgentChannels.listWorkspaceFiles);
		const changed = watch.mock.calls[0].at(-1) as unknown as (type: string, file: string) => void;
		jest.replaceProperty(path, 'sep', '\\' as never);
		changed('rename', '.git\\index');
		changed('rename', 'notes\\deep\\idea.md');
		expect(page.send.mock.calls).toEqual([[AgentChannels.workspaceChanged, { type: 'rename', path: 'notes/deep/idea.md' }]]);
	});

	it('save what was typed last as a page closes, after what is still being written and not over a file changed since', async () => {
		const file = path.join(data, 'project', 'todo.md');
		const listener = (ipcMain.on as jest.Mock).mock.calls.filter(([name]) => name === AgentChannels.leaveWorkspaceFile).at(-1)[1];
		const leave = (event: object, ...args: unknown[]): Promise<boolean> =>
			new Promise((resolve) => listener(Object.defineProperty({ ...event }, 'returnValue', { set: resolve }), ...args));
		fs.writeFileSync(file, 'old');
		const writing = call(AgentChannels.writeWorkspaceFile, 'todo.md', 'typed', PROJECT);
		expect(await leave(own, 'todo.md', 'typed last', 'typed', PROJECT)).toBe(true);
		await writing;
		expect(fs.readFileSync(file, 'utf8')).toBe('typed last');

		expect(await leave(own, 'todo.md', 'mine', 'typed', PROJECT)).toBe(false);
		expect(await leave(own, 'todo.md', undefined, 'typed last', PROJECT)).toBe(false);
		expect(await leave(own, '../project/todo.md', 'mine', 'typed last')).toBe(false);
		expect(await leave({ sender, senderFrame: { ...appPage } }, 'todo.md', 'mine', 'typed last', PROJECT)).toBe(false);
		const web = { url: 'https://example.com/index.html' };
		const page = { id: 1, mainFrame: web };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValueOnce({ id: 7, webContents: page });
		expect(await leave({ sender: page, senderFrame: web }, 'todo.md', 'mine', 'typed last', PROJECT)).toBe(false);
		(BrowserWindow.fromWebContents as jest.Mock).mockReset().mockReturnValue({ id: 7, webContents: sender });
		inApp = 'somebodys-app';
		expect(await leave(own, 'todo.md', 'mine', 'typed last', PROJECT)).toBe(false);
		expect(fs.readFileSync(file, 'utf8')).toBe('typed last');
	});

	it('go on in the worktree of a chat that was not sent before the app was closed', () => {
		const [kept, broken] = [randomUUID(), randomUUID()];
		const tree = { folder: path.join(data, 'site-worktrees', 'idea'), git: path.join(data, 'site', '.git') };
		keptTrees().set('trees', { [kept]: tree, [broken]: { folder: 5 } as never });
		new AgentIpc().register({ logger: { info: jest.fn() }, bots: team, chats: {}, windows: {}, apps: {} } as never, {} as never);
		expect(pendingWorktrees.get(kept)).toEqual(tree);
		expect(pendingWorktrees.has(broken)).toBe(false);
		pendingWorktrees.clear();
		keptTrees().set('trees', {});
	});

	it('switch the branch of the folder of a chat, but not under a terminal at work in it', async () => {
		const git = (...args: string[]): string =>
			execFileSync('git', ['-C', path.join(data, 'workspace'), '-c', 'user.name=Ada', '-c', 'user.email=ada@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
		git('init', '-q', '-b', 'main');
		git('commit', '-q', '--allow-empty', '--no-verify', '-m', 'First');
		let atWork = [randomUUID()];
		Object.assign(team, { terminals: { atWork: () => atWork } });
		await expect(call(AgentChannels.switchBranch, SESSION, 'idea')).rejects.toThrow('is working in this folder');
		expect(await call(AgentChannels.getRepository, SESSION)).toMatchObject({ branch: 'main' });
		atWork = [];
		await call(AgentChannels.switchBranch, SESSION, ' idea ');
		expect(await call(AgentChannels.getRepository, SESSION)).toMatchObject({ branch: 'idea' });
		fs.rmSync(path.join(data, 'workspace', '.git'), { recursive: true });
		expect(await call(AgentChannels.getRepository, SESSION)).toBeUndefined();
		await expect(call(AgentChannels.switchBranch, SESSION, 'main')).rejects.toThrow('repository');
	});

	it('keep the categories of each workspace apart and drop what is no category', async () => {
		const work = { id: 'c1', name: 'Work' };
		await call(AgentChannels.setCategories, { categories: [work, { id: 'c2' }], assignments: { [SESSION]: 'c1', other: 4 }, collapsed: ['c1', null] }, PROJECT);
		expect(await call(AgentChannels.getCategories, PROJECT)).toEqual({ categories: [work], assignments: { [SESSION]: 'c1' }, collapsed: ['c1'] });
		expect(await call(AgentChannels.getCategories)).toBeNull();
	});

	it('count the Kucedr tokens of a chat from its calls, those of other providers left out', async () => {
		const chat = randomUUID();
		const folder = path.join(resolveWorkspace('default').sessions, chat);
		const used = (providerId: string, costMicros: number): string =>
			JSON.stringify({ timestamp: '2026-12-10T00:00:00.000Z', event: { type: 'model_call_end', providerId, model: 'm', usage: { inputTokens: 1, outputTokens: 1, costMicros } } });
		expect(await call(AgentChannels.getCredits, chat)).toBe(0);
		fs.mkdirSync(folder, { recursive: true });
		fs.writeFileSync(path.join(folder, 'run.jsonl'), [used('kucedr', 10.2), used('openai', 900), used('kucedr', 5)].join('\n'));
		expect(await call(AgentChannels.getCredits, chat)).toBe(16);
	});

	it('say when knowledge is off, and open no folder after a cancelled dialog', async () => {
		await expect(call(AgentChannels.ragSearch, 'a question')).rejects.toThrow('Knowledge is disabled.');
		(dialog.showOpenDialog as jest.Mock).mockResolvedValue({ canceled: true, filePaths: ['/ignored'] });
		expect(await call(AgentChannels.policyPickDirectory)).toBeUndefined();
		expect(await call(AgentChannels.importWorkspaceEntries, '')).toEqual([]);
		(shell.openPath as jest.Mock).mockResolvedValueOnce('no such folder');
		await expect(call(AgentChannels.openSessionsFolder)).rejects.toThrow('no such folder');
	});
});
