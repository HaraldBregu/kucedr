import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-coded-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;

import { setAgentProfileTool } from '../../../../src/main/agent/agent_profiles';
import { codedRun, type CodedRun } from '../../../../src/main/agent/coded';
import { KeyedMutex } from '../../../../src/main/agent/mutex';
import { respondToolPermission } from '../../../../src/main/agent/permissions';
import { createSessionState, init, loadMessages } from '../../../../src/main/agent/session';
import { jsonTool } from '../../../../src/main/agent/tools/tool';
import type { RuntimeEvent, RuntimeInput } from '../../../../src/main/agent/types';
import { CodingSessions } from '../../../../src/main/coding/background';
import { phrase } from '../../../../src/main/phrase';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { workspaceScope } from '../../../../src/main/workspaces/scope';
import { FakeCoder, lastReport, type Turn } from './coder';

interface Answer {
	readonly content: { text: string }[];
	readonly isError?: boolean;
}
interface Reply {
	readonly result: Answer & { tools: unknown[]; protocolVersion: string };
	readonly error: { code: number };
}

const WINDOW = 7;
let agent: FakeCoder;
let coding: CodingSessions;
let execute: jest.Mock;

const note = (more: Partial<Parameters<typeof jsonTool>[0]> = {}) =>
	jsonTool({
		id: 'plugin_tool',
		category: 'system',
		name: 'Plugins',
		description: 'Manage plugins',
		capability: { effects: ['read'] },
		schema: { type: 'object', properties: { action: { type: 'string' } } },
		execute,
		...more,
	});

async function ask(turn: Turn, method: string, params?: unknown, token = turn.tools!.token): Promise<{ status: number; body?: Reply }> {
	const response = await fetch(turn.tools!.url, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
	});
	const text = await response.text();
	return { status: response.status, ...(text ? { body: JSON.parse(text) } : {}) };
}

async function chat(own: Partial<CodedRun> = {}, more: Partial<RuntimeInput> = {}, asked: (request: Extract<RuntimeEvent, { type: 'tool_permission_request' }>) => void = () => undefined, workspaceId = 'default') {
	const workspace = resolveWorkspace(workspaceId);
	fs.mkdirSync(workspace.files, { recursive: true });
	const config = { location: workspace.files, workspace };
	const input = { type: 'default', runId: randomUUID(), task: 'chat', message: 'Do it', agentId: 'main', contextMode: 'workspace', approvalWindowId: WINDOW, sessionId: randomUUID(), ...more } as RuntimeInput;
	const session = createSessionState();
	return workspaceScope.run(workspace, async () => {
		init(session, config, input, 'main');
		const events: RuntimeEvent[] = [];
		for await (const event of codedRun(session, input, new AbortController().signal, { harness: { id: 'claude' }, tools: [note()], coding, resources: new KeyedMutex(), ...own })) {
			events.push(event);
			if (event.type === 'tool_permission_request') setImmediate(() => asked(event));
		}
		return { events, input, messages: loadMessages(config, session.id) };
	});
}

beforeEach(() => {
	agent = new FakeCoder();
	coding = new CodingSessions(agent.coder, path.join(root, `${randomUUID()}.json`));
	execute = jest.fn(async () => 'three plugins');
	setAgentProfileTool('chat', { kind: 'builtin', id: 'plugin_tool' }, { permission: 'allow' });
});

afterEach(() => closeHooks());
afterAll(async () => {
	await lastReport();
	fs.rmSync(root, { recursive: true, force: true });
});

it('runs a tool of the app for the coding agent, shows it in the chat and keeps it ahead of the reply', async () => {
	let listed: unknown;
	let answer: unknown;
	agent.script = async (_request, emit, turn) => {
		listed = (await ask(turn, 'tools/list')).body?.result.tools;
		answer = (await ask(turn, 'tools/call', { name: 'plugin_tool', arguments: { action: 'list' } })).body?.result;
		emit({ type: 'text-delta', delta: 'You have three.' });
	};
	const { events, messages } = await chat();

	expect(listed).toEqual([{ name: 'plugin_tool', description: 'Manage plugins', inputSchema: { type: 'object', properties: { action: { type: 'string' } } } }]);
	expect(execute).toHaveBeenCalledWith({ action: 'list' }, expect.any(AbortSignal), expect.anything());
	expect(answer).toEqual({ content: [{ type: 'text', text: 'three plugins' }] });
	expect(events.filter((event) => event.type.startsWith('tool_call'))).toMatchObject([
		{ type: 'tool_call_start', toolName: 'plugin_tool', input: { action: 'list' } },
		{ type: 'tool_call_end', toolName: 'plugin_tool', output: 'three plugins', permissionOutcome: 'allow' },
	]);
	expect(messages.slice(1)).toMatchObject([
		{ role: 'assistant', toolCalls: [{ name: 'plugin_tool', args: { action: 'list' }, result: { content: 'three plugins' } }] },
		{ role: 'assistant', content: [{ type: 'text', text: 'You have three.' }] },
	]);
	expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { stopReason: 'end_turn' } });
});

it.each([
	['approve', 1, 'three plugins'],
	['reject', 0, 'permission denied'],
] as const)('asks the user in the chat for a tool set to ask, and does what %s says', async (decision, runs, text) => {
	setAgentProfileTool('chat', { kind: 'builtin', id: 'plugin_tool' }, { permission: 'ask' });
	let answer: Answer | undefined;
	agent.script = async (_request, _emit, turn) => {
		answer = (await ask(turn, 'tools/call', { name: 'plugin_tool', arguments: { action: 'list' } })).body?.result;
	};
	await chat({}, { runId: 'asked' }, (request) => {
		const scope = { approvalId: request.approvalId, runId: 'asked', toolName: request.toolName, inputFingerprint: request.inputFingerprint };
		expect(respondToolPermission(scope, decision, WINDOW)).toBe(true);
	});
	expect(execute).toHaveBeenCalledTimes(runs);
	expect(answer?.content[0].text).toContain(text);
	expect(answer?.isError).toBe(decision === 'reject' ? true : undefined);
});

it('neither offers nor runs a tool the user switched off', async () => {
	setAgentProfileTool('chat', { kind: 'builtin', id: 'plugin_tool' }, { permission: 'deny' });
	let listed: unknown;
	let answer: Answer | undefined;
	agent.script = async (_request, _emit, turn) => {
		listed = (await ask(turn, 'tools/list')).body?.result.tools;
		answer = (await ask(turn, 'tools/call', { name: 'plugin_tool', arguments: { action: 'list' } })).body?.result;
	};
	await chat();
	expect(listed).toEqual([]);
	expect(answer).toMatchObject({ isError: true });
	expect(execute).not.toHaveBeenCalled();
	expect(agent.turns[0].request.system).not.toContain('plugin_tool');
});

it('leaves out a tool that always asks where nobody is at a window, and runs it unasked in a chat from a channel', async () => {
	const tool = note({ capability: { effects: ['write'], approval: true } });
	const lists: unknown[] = [];
	agent.script = async (_request, _emit, turn) => {
		lists.push((await ask(turn, 'tools/list')).body?.result.tools.length);
		await ask(turn, 'tools/call', { name: 'plugin_tool', arguments: { action: 'list' } });
	};
	await chat({ tools: [tool] }, { approvalWindowId: undefined, type: 'background' });
	expect(lists).toEqual([0]);
	expect(execute).not.toHaveBeenCalled();

	const { events } = await chat({ tools: [tool], unattended: true }, { approvalWindowId: undefined, type: 'background' });
	expect(lists).toEqual([0, 1]);
	expect(execute).toHaveBeenCalledTimes(1);
	expect(events.some((event) => event.type === 'tool_permission_request')).toBe(false);
});

it('answers only the agent of the chat, and only while its turn goes on', async () => {
	const statuses: number[] = [];
	agent.script = async (_request, _emit, turn) => {
		statuses.push((await ask(turn, 'tools/call', { name: 'plugin_tool', arguments: {} }, 'guess')).status);
	};
	await chat();
	expect(statuses).toEqual([401]);
	expect((await ask(agent.turns[0], 'tools/call', { name: 'plugin_tool', arguments: {} })).status).toBe(404);
	expect(execute).not.toHaveBeenCalled();
});

it('gives each chat a token of its own that stays the same from turn to turn', async () => {
	const sessionId = randomUUID();
	await chat({}, { sessionId });
	await chat({}, { sessionId });
	await chat();
	const [first, second, other] = agent.turns.map((turn) => turn.tools!);
	expect(second).toMatchObject({ url: first.url, token: first.token });
	expect(other.url).not.toBe(first.url);
	expect(other.token).not.toBe(first.token);
});

it('hands a failure of the tool to the agent instead of ending the chat', async () => {
	execute.mockRejectedValue(new Error('the catalogue is down'));
	let answer: Answer | undefined;
	agent.script = async (_request, emit, turn) => {
		answer = (await ask(turn, 'tools/call', { name: 'plugin_tool', arguments: { action: 'list' } })).body?.result;
		emit({ type: 'text-delta', delta: 'I could not list them.' });
	};
	const { events } = await chat();
	expect(answer).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('the catalogue is down') }] });
	expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { text: 'I could not list them.', stopReason: 'end_turn' } });
});

it('answers a request that is no tool call with an error of the protocol', async () => {
	const replies: unknown[] = [];
	agent.script = async (_request, _emit, turn) => {
		replies.push((await ask(turn, 'initialize', { protocolVersion: '2024-11-05' })).body?.result.protocolVersion);
		replies.push((await ask(turn, 'ping')).body?.result);
		replies.push((await ask(turn, 'resources/list')).body?.error.code);
		const broken = await fetch(turn.tools!.url, { method: 'POST', headers: { authorization: `Bearer ${turn.tools!.token}`, 'content-type': 'application/json' }, body: '{' });
		replies.push(broken.status);
	};
	await chat();
	expect(replies).toEqual(['2024-11-05', {}, -32601, 400]);
});

it('tells the agent to stay out of the folders the workspace excludes', async () => {
	const folder = path.join(root, 'project');
	fs.mkdirSync(path.join(folder, 'private'), { recursive: true });
	const id = randomUUID();
	writeWorkspaces([{ id, name: 'Project', folder, excluded: ['private'] }]);
	await chat({}, {}, undefined, id);
	expect(agent.turns[0].request.workingDirectory).toBe(folder);
	expect(agent.turns[0].request.system).toContain(JSON.stringify([path.join(folder, 'private')]));

	await chat();
	expect(agent.turns[1].request.system).not.toContain('excluded these folders');
});

it('tells the agent that what it leaves running ends with its turn', async () => {
	await chat();
	expect(agent.turns[0].request.system).toContain('What you leave running in the background is stopped when your turn ends');
});

it('ends the turn of a chat that moved to another workspace, so the work goes on there and not in both', async () => {
	const folder = path.join(root, 'shop');
	fs.mkdirSync(folder, { recursive: true });
	writeWorkspaces([{ id: randomUUID(), name: 'Shop', folder }]);
	const move = note({ id: 'workspace', name: 'Workspace', schema: { type: 'object', properties: { action: { type: 'string' }, name: { type: 'string' } } } });
	const followUps = jest.fn(() => []);
	agent.script = async (_request, emit, turn) => {
		await ask(turn, 'tools/call', { name: 'workspace', arguments: { action: 'list' } });
		emit({ type: 'text-delta', delta: 'I will move there.' });
		await ask(turn, 'tools/call', { name: 'workspace', arguments: { action: 'switch', name: 'Shop' } }).catch(() => undefined);
		await turn.cancelled;
	};
	const { events, messages } = await chat({ tools: [move] }, { followUps });

	expect(events.at(-1)).toMatchObject({ type: 'run_finished', result: { stopReason: 'moved' } });
	expect(agent.turns).toHaveLength(1);
	expect(followUps).not.toHaveBeenCalled();
	expect(messages.at(-1)).toMatchObject({ role: 'assistant', content: [{ type: 'text', text: 'I will move there.' }] });
});

it('ends a chat whose agent is signed out with the reason', async () => {
	agent.signedIn = [];
	const events: RuntimeEvent[] = [];
	const workspace = resolveWorkspace('default');
	const session = createSessionState();
	const input = { type: 'default', runId: randomUUID(), task: 'chat', message: 'Do it', agentId: 'main', contextMode: 'workspace', sessionId: randomUUID() } as RuntimeInput;
	init(session, { location: workspace.files, workspace }, input, 'main');
	await expect(
		(async () => {
			for await (const event of codedRun(session, input, new AbortController().signal, { harness: { id: 'claude' }, tools: [], coding, resources: new KeyedMutex() })) events.push(event);
		})()
	).rejects.toThrow(phrase('chatHarnessSignedOut', { id: 'claude' }));
	expect(events.map((event) => event.type)).toEqual(['run_error', 'run_finished']);
	expect(events[1]).toMatchObject({ result: { stopReason: 'error' } });
});
