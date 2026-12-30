import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-chats-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockStream = jest.fn();
jest.mock('../../../../src/main/agent/runner/run_stream', () => ({ stream: (...args: unknown[]) => mockStream(...args) }));

import { Agent } from '../../../../src/main/agent/agent';
import { getHarness, setDefaultModel, setHarness } from '../../../../src/main/agent/agent_store';
import type { AgentSendOptions } from '../../../../src/main/agent/chats';
import type { RunParts } from '../../../../src/main/agent/runner/parts';
import type { ExecSandbox } from '../../../../src/main/agent/sandbox';
import { messagesFile } from '../../../../src/main/agent/session/session_messages_file';
import { setAnonymous } from '../../../../src/main/agent/session/session_set_anonymous';
import { startInfo } from '../../../../src/main/agent/session/session_start_info';
import type { Staff } from '../../../../src/main/agent/staff';
import { registry } from '../../../../src/main/agent/tools/core/process';
import type { RuntimeEvent, RunSignal } from '../../../../src/main/agent/types';
import { channelRecord } from '../../../../src/main/channels/record';
import { CodingSessions } from '../../../../src/main/coding/background';
import { phrase } from '../../../../src/main/phrase';
import { providersStorePath } from '../../../../src/main/providers/providers_store';
import * as runs from '../../../../src/main/runs/forget';
import { setProvider } from '../../../../src/main/settings_store';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { withinWorkspace } from '../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import type { AgentResponseEvent } from '../../../../src/shared/agent_types';
import type { MemoryService } from '../../../../src/shared/memory_types';
import { FakeCoder, lastReport, say } from './coder';

const PROJECT = randomUUID();
const CASE = randomUUID();
const { sessions } = resolveWorkspace('default');
let coder: FakeCoder;
let coding: CodingSessions;
let agent: Agent;

const make = (memory?: Partial<MemoryService>): Agent => new Agent({ reset: jest.fn() } as unknown as ExecSandbox, memory && (() => memory as MemoryService), coding);
const send = (message: string, options: Partial<AgentSendOptions> = {}): Promise<string> =>
	agent.send(message, 'main', { type: 'default', ...options } as AgentSendOptions);
const until = async (ready: () => unknown): Promise<void> => {
	for (const end = Date.now() + 3_000; !ready(); await new Promise((resolve) => setImmediate(resolve)))
		if (Date.now() > end) throw new Error('It never happened.');
};
const texts = (sessionId: string): string[] => agent.getLastMessages(sessionId).map((message) => message.content);

function hold(text = 'Late answer'): { started: () => boolean; release: () => void } {
	let release = (): void => undefined;
	const gate = new Promise<void>((resolve) => (release = resolve));
	const before = coder.turns.length;
	coder.script = async (_request, emit, turn) => {
		emit({ type: 'text-delta', delta: 'Working. ' });
		await Promise.race([gate, turn.cancelled]);
		emit({ type: 'text-delta', delta: text });
	};
	return { started: () => coder.turns.length > before, release: () => release() };
}

function model(run: (signal: AbortSignal) => AsyncGenerator<Partial<RuntimeEvent>>): void {
	mockStream.mockImplementation((_config: unknown, _session: unknown, _input: unknown, signal: AbortSignal) => run(signal));
}

beforeEach(() => {
	fs.rmSync(sessions, { recursive: true, force: true });
	for (const name of ['project', 'case']) fs.mkdirSync(path.join(root, name), { recursive: true });
	writeWorkspaces([
		{ id: PROJECT, name: 'Project', folder: path.join(root, 'project') },
		{ id: CASE, name: 'Case', folder: path.join(root, 'case'), sealed: true },
	]);
	coder = new FakeCoder();
	coding = new CodingSessions(coder.coder, path.join(root, `${randomUUID()}.json`));
	agent = make();
	mockStream.mockReset();
	setDefaultModel({ providerId: 'openai', modelId: 'gpt-5' });
	setHarness({ id: 'claude' });
});

afterEach(() => {
	agent.cancelAll();
	closeHooks();
});
afterAll(async () => {
	await lastReport();
	fs.rmSync(root, { recursive: true, force: true });
});

describe('the list of chats', () => {
	it('shows a chat while it answers and after, the one written to last on top', async () => {
		const [older, newer] = [randomUUID(), randomUUID()];
		await send('First chat', { sessionId: older });
		const held = hold();
		const answer = send('Second chat', { sessionId: newer });
		await until(held.started);

		expect(agent.listSessions().map(({ id, title, runStatus }) => [id, title, runStatus])).toEqual([
			[newer, 'Second chat', 'running'],
			[older, 'First chat', undefined],
		]);
		held.release();
		await answer;
		expect(agent.listSessions().map(({ runStatus }) => runStatus)).toEqual([undefined, undefined]);

		await new Promise((resolve) => setTimeout(resolve, 5));
		await send('Again', { sessionId: older });
		expect(agent.listSessions().map(({ id }) => id)).toEqual([older, newer]);
	});

	it('keeps the chats of each workspace apart', async () => {
		const here = randomUUID();
		const there = randomUUID();
		await send('Here', { sessionId: here });
		await withinWorkspace(PROJECT, () => send('There', { sessionId: there }));
		expect(agent.listSessions().map(({ id }) => id)).toEqual([here]);
		expect(withinWorkspace(PROJECT, () => agent.listSessions()).map(({ id }) => id)).toEqual([there]);

		const held = hold();
		const answer = withinWorkspace(PROJECT, () => send('At work there'));
		await until(held.started);
		expect(agent.listSessions().map(({ id }) => id)).toEqual([here]);
		held.release();
		await answer;
	});

	it('says what a chat waits on the user for, and counts it as waiting', async () => {
		const sessionId = randomUUID();
		const signals: RunSignal[] = [];
		agent.onRun = (signal) => signals.push(signal);
		coder.script = async (_request, emit, turn) => {
			const answer = turn.answered('approval');
			emit({ type: 'interaction', kind: 'approval', requestId: 'approval', toolName: 'Bash', input: { command: 'make' } });
			await answer;
			await Promise.race([gate, turn.cancelled]);
		};
		let release = (): void => undefined;
		const gate = new Promise<void>((resolve) => (release = resolve));
		const answer = send('Build it', { sessionId, runId: 'run', windowId: 1, streamEvent: () => undefined });
		await until(() => signals.some(({ phase }) => phase === 'waiting'));

		expect(agent.listSessions()[0]).toMatchObject({ id: sessionId, needs: 'Bash' });
		expect(agent.listActivity()).toEqual({ default: { running: 0, waiting: 1 } });
		expect(agent.busy).toBe(false);

		agent.answered('run');
		expect(agent.listSessions()[0].needs).toBeUndefined();
		expect(agent.listActivity()).toEqual({ default: { running: 1, waiting: 0 } });
		expect(agent.busy).toBe(true);
		release();
		agent.cancel('run', 1);
		await answer;
		expect(agent.listActivity()).toEqual({});
		expect(signals.map(({ phase }) => phase)).toEqual(['started', 'waiting', 'finished']);
	});

	it('is not held up by chats that wait for the user', async () => {
		coder.script = async (_request, emit, turn) => {
			emit({ type: 'interaction', kind: 'approval', requestId: 'approval', toolName: 'Bash', input: { command: 'make' } });
			await Promise.race([turn.answered('approval'), turn.cancelled]);
		};
		const asking = ['One', 'Two', 'Three'].map((text) => send(text, { windowId: 1, streamEvent: () => undefined }));
		await until(() => agent.listActivity().default?.waiting === 3);
		coder.script = say('At once.');
		expect(await send('Meanwhile')).toBe('At once.');
		expect(agent.listActivity()).toEqual({ default: { running: 0, waiting: 3 } });
		agent.cancelWindow(1);
		await Promise.all(asking);
	});
});

describe('a chat at work', () => {
	it('answers only to the window that sent the message', async () => {
		const held = hold();
		const answer = send('Mine', { runId: 'mine', windowId: 1, streamEvent: () => undefined });
		await until(held.started);

		expect(agent.followUp('mine', { id: 'f1', text: 'Not yours' }, 2)).toBe(false);
		expect(agent.followUp('mine', { id: 'f2', text: 'Also this' }, 1)).toBe(true);
		expect(agent.followUp('mine', { id: 'f3', text: 'Taken back' }, 1)).toBe(true);
		expect(agent.cancelFollowUp('mine', 'f3', 2)).toBe(false);
		expect(agent.cancelFollowUp('mine', 'f3', 1)).toBe(true);
		expect(agent.cancel('mine', 2)).toBe(false);
		expect([agent.runsIn(1), agent.runsIn(2)]).toEqual([true, false]);
		held.release();
		await answer;
		expect(coder.turns.map((turn) => turn.request.input)).toEqual(['Mine', 'Also this']);
	});

	it('takes no message once it is stopped, nor one of a window into a run the chat app started', async () => {
		const held = hold();
		const stopped = send('Mine', { runId: 'stopped' });
		await until(held.started);
		agent.cancel('stopped');
		expect(agent.followUp('stopped', { id: 'f1', text: 'Too late' })).toBe(false);
		await stopped;

		const channel = randomUUID();
		channelRecord('telegram', (record) => Object.assign(record, { session: channel, chats: { [channel]: '42' }, links: { 42: { name: 'Ann', since: '' } }, harness: { id: 'claude' } }));
		const other = hold();
		const answer = send('From my phone', { sessionId: channel, runId: 'phone', writtenAt: 1 });
		await until(other.started);
		expect(agent.followUp('phone', { id: 'f2', text: 'From the desk' }, 1)).toBe(false);
		expect(agent.followUp('phone', { id: 'f3', text: 'From the phone too' })).toBe(true);
		other.release();
		await answer;
		channelRecord('telegram', (record) => Object.assign(record, { session: undefined, chats: {}, harness: undefined }));
	});

	it('is stopped with its window, and one no window sent goes on', async () => {
		const held = hold();
		const closed = send('In a window', { windowId: 1, streamEvent: () => undefined });
		const kept = send('In none');
		await until(() => coder.turns.length === 2);
		agent.cancelWindow(1);
		await closed;
		expect(agent.listActivity()).toEqual({ default: { running: 1, waiting: 0 } });
		held.release();
		expect(await kept).toBe('Working. Late answer');
	});

	it('shows a window that opens it what it said so far, and the whole of it once it ended', async () => {
		const sessionId = randomUUID();
		const held = hold();
		const answer = send('Tell me', { sessionId, runId: 'told' });
		await until(held.started);
		await until(() => agent.getSessionSnapshot(sessionId).activeRun?.events.some((event) => event.type === 'text_delta'));

		const { activeRun, messages } = agent.getSessionSnapshot(sessionId);
		expect(activeRun).toMatchObject({ runId: 'told', message: 'Tell me', status: 'running' });
		expect(activeRun?.events.filter((event) => event.type === 'text_delta')).toMatchObject([{ delta: 'Working. ' }]);
		expect(messages.map((message) => message.content)).toEqual(['Tell me']);
		expect(withinWorkspace(PROJECT, () => agent.getSessionSnapshot(sessionId)).activeRun).toBeUndefined();

		held.release();
		await answer;
		expect(agent.getSessionSnapshot(sessionId).activeRun).toBeUndefined();
		expect(texts(sessionId)).toEqual(['Tell me', 'Working. Late answer']);
	});

	it('can be renamed, pinned and archived only once its answer is kept, while other chats change at once', async () => {
		const [busy, idle] = [randomUUID(), randomUUID()];
		await send('Idle', { sessionId: idle });
		const held = hold();
		const answer = send('Busy', { sessionId: busy });
		await until(held.started);
		let renamed = false;
		const changes = [agent.renameSession(busy, 'My name').then(() => (renamed = true)), agent.pinSession(busy, true), agent.archiveSession(busy, true)];
		await agent.renameSession(idle, 'Other name');
		expect(renamed).toBe(false);
		held.release();
		await Promise.all([answer, ...changes]);

		const list = agent.listSessions();
		expect(list.find(({ id }) => id === busy)).toMatchObject({ title: 'My name', pinned: true, archived: true });
		expect(list.find(({ id }) => id === idle)).toMatchObject({ title: 'Other name', pinned: false });
		expect(texts(busy)).toEqual(['Busy', 'Working. Late answer']);
	});

	it('goes silent on a stop from the chat app it was written in, and says so for one a report started', async () => {
		const signals: RunSignal[] = [];
		agent.onRun = (signal) => void (signal.phase === 'finished' && signals.push(signal));
		for (const phone of [true, undefined]) {
			const sessionId = randomUUID();
			const held = hold();
			const answer = send('From the phone', { sessionId, phone });
			await until(held.started);
			await until(() => agent.getSessionSnapshot(sessionId).activeRun?.events.some((event) => event.type === 'text_delta'));
			expect(agent.cancelUnattended(sessionId)).toBe(true);
			await answer;
			await until(() => signals.at(-1)?.sessionId === sessionId);
		}
		expect(signals.map(({ stopReason, text }) => [stopReason, text === ''])).toEqual([
			['cancelled', true],
			['cancelled', false],
		]);
	});

	it('is not stopped as an unattended one when a window sent it', async () => {
		const sessionId = randomUUID();
		const held = hold();
		const answer = send('In a window', { sessionId, windowId: 1, streamEvent: () => undefined });
		await until(held.started);
		expect(agent.cancelUnattended(sessionId)).toBe(false);
		held.release();
		expect(await answer).toContain('Late answer');
	});
});

describe('deleting and clearing', () => {
	it('leaves nothing of a chat that is deleted while it answers', async () => {
		const sessionId = randomUUID();
		const remove = jest.fn(async () => undefined);
		agent = make({ remove, capture: jest.fn(async () => undefined), getConfig: () => ({ enabled: false }) as never });
		await send('Remember this', { sessionId });
		const held = hold();
		const answer = send('And more', { sessionId });
		await until(held.started);
		const [terminate, forget, detach] = [jest.spyOn(registry, 'terminate'), jest.spyOn(runs, 'forgetRuns'), jest.spyOn(coding, 'detachChat')];
		const deleted = agent.deleteSession(sessionId);
		for (const left of [terminate, forget, detach]) expect(left).toHaveBeenCalledWith(sessionId);
		await Promise.all([answer, deleted]);

		expect(fs.existsSync(path.join(sessions, sessionId))).toBe(false);
		expect(agent.listSessions()).toEqual([]);
		expect(coding.activity().sessions).toEqual([]);
		expect(coder.deleteSession).toHaveBeenCalledWith('project', sessionId);
		expect(remove).toHaveBeenCalledWith(sessionId);
	});

	it('deletes only that chat', async () => {
		const [kept, gone] = [randomUUID(), randomUUID()];
		await send('Keep me', { sessionId: kept });
		await send('Delete me', { sessionId: gone });
		await agent.deleteSession(gone);
		expect(agent.listSessions().map(({ id }) => id)).toEqual([kept]);
		expect(texts(kept)).toEqual(['Keep me', 'Done.']);
	});

	it('starts a cleared chat over in a new session of the agent, with its name and pick kept', async () => {
		const sessionId = randomUUID();
		await send('Old talk', { sessionId });
		await agent.renameSession(sessionId, 'My chat');
		agent.setSessionHarness(sessionId, { id: 'claude', modelId: 'opus' });
		const held = hold();
		const answer = send('Still running', { sessionId });
		await until(held.started);
		await Promise.all([answer, agent.clearMessages(sessionId)]);

		expect(texts(sessionId)).toEqual([]);
		expect(agent.listSessions()).toMatchObject([{ id: sessionId, title: 'My chat' }]);
		expect(agent.shownModel(sessionId).harness).toEqual({ id: 'claude', modelId: 'opus' });
		expect(coder.deleteSession).toHaveBeenCalledWith('project', sessionId);
		coder.script = say('Fresh.');
		await send('New talk', { sessionId });
		expect(texts(sessionId)).toEqual(['New talk', 'Fresh.']);
	});
});

it('compacts no chat a coding agent answers in, and keeps its messages', async () => {
	const sessionId = randomUUID();
	await send('Build it', { sessionId, pickModel: true });
	await expect(agent.compactSession(sessionId)).rejects.toThrow(phrase('compactCoded'));
	expect(texts(sessionId)).toEqual(['Build it', 'Done.']);
});

it('compacts no chat of a background task', async () => {
	const task = randomUUID();
	fs.mkdirSync(path.join(sessions, task), { recursive: true });
	fs.writeFileSync(path.join(sessions, task, 'info.json'), JSON.stringify({ type: 'task' }));
	await expect((async () => agent.compactSession(task))()).rejects.toThrow(phrase('compactMainOnly'));
});

describe('changing what was written', () => {
	const capture = jest.fn(async (_session: string, _messages: readonly { content?: unknown }[]) => undefined);
	const remove = jest.fn(async (_session: string) => undefined);
	const talk = async (sessionId: string): Promise<void> => {
		for (const message of ['I live in Rome', 'And I like tea']) await send(message, { sessionId });
		capture.mockClear();
	};

	beforeEach(() => {
		agent = make({ capture, remove, getConfig: () => ({ includeInPrompt: false }) } as unknown as Partial<MemoryService>);
	});

	it('goes back to a message and gives memory the chat as it is now', async () => {
		const sessionId = randomUUID();
		await talk(sessionId);
		await expect(agent.editUserMessage(sessionId, 1, 'I live in Bozen')).resolves.toBe(true);
		expect(texts(sessionId)).toEqual(['I live in Bozen']);
		expect(capture).toHaveBeenCalledTimes(1);
		expect(JSON.stringify(capture.mock.calls[0][1])).toContain('Bozen');
		expect(JSON.stringify(capture.mock.calls[0][1])).not.toContain('Rome');
	});

	it('gives memory nothing of an anonymous chat, nor of a message that is not there', async () => {
		const sessionId = randomUUID();
		await talk(sessionId);
		await expect(agent.editUserMessage(sessionId, 7, 'Nothing')).resolves.toBe(false);
		const anonymous = randomUUID();
		setAnonymous(anonymous, sessions, true);
		fs.mkdirSync(path.join(sessions, anonymous), { recursive: true });
		fs.writeFileSync(path.join(sessions, anonymous, 'messages.json'), JSON.stringify([{ role: 'user', content: 'I live in Rome' }]));
		await expect(agent.editUserMessage(anonymous, 0, 'Secret')).resolves.toBe(true);
		expect(texts(anonymous)).toEqual(['Secret']);
		expect(capture).not.toHaveBeenCalled();
	});

	it('has memory read a chat on a coding agent with the model set for it, not with the one of new chats', async () => {
		const own = { providerId: 'openai', modelId: 'of-the-bot' };
		class Bots extends Agent {
			protected override model(): typeof own {
				return own;
			}
		}
		agent = new Bots({ reset: jest.fn() } as unknown as ExecSandbox, () => ({ capture, remove, getConfig: () => ({ includeInPrompt: false }) }) as unknown as MemoryService, coding);
		const sessionId = randomUUID();
		startInfo(sessions, sessionId, { workspace: 'default', bot: 'bot-1', program: 'claude', harness: { id: 'claude' } });
		await send('I live in Rome', { sessionId });
		await agent.editUserMessage(sessionId, 0, 'I live in Bozen');
		expect(coder.turns).toHaveLength(1);
		expect(capture.mock.calls.map((call: unknown[]) => call[2])).toEqual([own, own]);
	});

	it('gives memory nothing of a message that was refused before its run', async () => {
		const sessionId = randomUUID();
		setHarness();
		mockStream.mockImplementation((_config, session: { pendingMessages?: unknown[] }) => {
			session.pendingMessages = [{ role: 'user', content: 'My address is secret' }];
			return (async function* () {
				yield* [];
				throw new Error('The key was refused.');
			})();
		});
		await expect(send('My address is secret', { sessionId })).rejects.toThrow('The key was refused.');
		expect(capture).not.toHaveBeenCalled();

		model(async function* () {
			yield { type: 'model_call_delta', delta: 'Noted.' };
		});
		await send('I live in Rome', { sessionId });
		expect(capture).toHaveBeenCalledTimes(1);
	});

	it('forgets a chat that is cleared or deleted', async () => {
		const [cleared, deleted] = [randomUUID(), randomUUID()];
		await talk(cleared);
		await talk(deleted);
		await agent.clearMessages(cleared);
		await agent.deleteSession(deleted);
		expect(remove.mock.calls.map(([session]) => session)).toEqual([cleared, deleted]);
	});
});

describe('a chat and its workspace', () => {
	it('moves with everything in it', async () => {
		const sessionId = randomUUID();
		await send('Take me along', { sessionId });
		await agent.renameSession(sessionId, 'Traveller');
		await agent.moveSession(sessionId, PROJECT);
		expect(agent.listSessions()).toEqual([]);
		withinWorkspace(PROJECT, () => {
			expect(agent.listSessions()).toMatchObject([{ id: sessionId, title: 'Traveller' }]);
			expect(texts(sessionId)).toEqual(['Take me along', 'Done.']);
		});
		expect(coding.activity().sessions.map(({ id, workspaceId }) => [id, workspaceId])).toEqual([[sessionId, PROJECT]]);
	});

	it('leaves a sealed case with nothing of it for the memory of the others', async () => {
		const disregard = jest.fn(async (_chats: unknown) => undefined);
		agent = make({ disregard, capture: jest.fn(async () => undefined), remove: jest.fn(async () => undefined) });
		model(async function* () {
			yield { type: 'model_call_delta', delta: 'Noted.' };
		});
		const sessionId = randomUUID();
		await withinWorkspace(CASE, async () => {
			await send('The client did it', { sessionId });
			await agent.moveSession(sessionId, 'default');
		});
		expect(disregard).toHaveBeenCalledTimes(1);
		expect(disregard.mock.calls[0][0]).toMatchObject([{ id: sessionId, messages: [{ content: 'The client did it' }] }]);
		await agent.moveSession(sessionId, PROJECT);
		expect(disregard).toHaveBeenCalledTimes(1);
	});

	it('is not moved from another workspace, nor to one that is gone', async () => {
		const sessionId = randomUUID();
		await withinWorkspace(PROJECT, () => send('Mine', { sessionId }));
		await expect(agent.moveSession(sessionId, 'default')).rejects.toThrow();
		expect(() => withinWorkspace(PROJECT, () => agent.moveSession(sessionId, randomUUID()))).toThrow();
		expect(withinWorkspace(PROJECT, () => agent.listSessions())).toHaveLength(1);
	});

	it('refuses a message when the folder of the workspace is gone, and makes neither the folder nor a chat', async () => {
		fs.rmSync(path.join(root, 'project'), { recursive: true });
		await withinWorkspace(PROJECT, async () => {
			await expect(send('Anyone there?')).rejects.toThrow(/folder/i);
			expect(agent.listSessions()).toEqual([]);
		});
		expect(fs.existsSync(path.join(root, 'project'))).toBe(false);
		expect(coder.turns).toEqual([]);
	});
});

describe('what answers in a chat', () => {
	it('is the coding agent new chats start on, and stays it when that changes', async () => {
		const sessionId = randomUUID();
		await send('Hello', { sessionId, pickModel: true });
		expect(coder.turns).toHaveLength(1);
		setHarness();
		expect(agent.shownModel(sessionId)).toMatchObject({ harness: { id: 'claude' }, agents: true });
		expect(agent.shownModel(randomUUID())).toEqual({ providerId: 'openai', modelId: 'gpt-5', agents: true });
		await send('Still you?', { sessionId });
		expect(coder.turns).toHaveLength(2);
		expect(mockStream).not.toHaveBeenCalled();
	});

	it('is the model of a chat that has one, whatever new chats start on', async () => {
		const sessionId = randomUUID();
		model(async function* () {
			yield { type: 'model_call_delta', delta: 'From a model' };
		});
		setHarness();
		await send('Hello', { sessionId, pickModel: true });
		setHarness({ id: 'claude' });
		expect(await send('Again', { sessionId })).toBe('From a model');
		expect(coder.turns).toEqual([]);
		expect(agent.shownModel(sessionId).harness).toBeUndefined();
	});

	it('is the model that answered last, also once the chat is cleared, but not in a chat from a chat app', async () => {
		setHarness();
		const [chat, channel] = [randomUUID(), randomUUID()];
		for (const sessionId of [chat, channel]) {
			fs.mkdirSync(path.join(sessions, sessionId), { recursive: true });
			fs.writeFileSync(path.join(sessions, sessionId, 'info.json'), JSON.stringify({ type: 'main' }));
			fs.writeFileSync(path.join(sessions, sessionId, 'messages.json'), JSON.stringify([{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello', usage: { context: { providerId: 'openai', modelId: 'older' } } }]));
		}
		channelRecord('telegram', (record) => Object.assign(record, { session: channel, chats: { [channel]: '42' }, links: { 42: { name: 'Ann', since: '' } } }));
		expect([agent.shownModel(chat).modelId, agent.shownModel(channel).modelId]).toEqual(['older', 'gpt-5']);
		await agent.clearMessages(chat);
		expect(agent.shownModel(chat).modelId).toBe('older');

		model(async function* () {
			yield { type: 'model_call_delta', delta: 'From a model' };
		});
		await send('From the desk', { sessionId: channel, pickModel: true });
		channelRecord('telegram', (record) => Object.assign(record, { model: { providerId: 'openai', modelId: 'of-the-channel' } }));
		expect(agent.shownModel(channel).modelId).toBe('of-the-channel');
		channelRecord('telegram', (record) => Object.assign(record, { session: undefined, chats: {}, model: undefined }));
	});

	it('has no time limit on a coding agent', async () => {
		jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
		try {
			const held = hold();
			const answer = send('Build it all');
			await until(held.started);
			await jest.advanceTimersByTimeAsync(3 * 60 * 60_000);
			expect(agent.listActivity()).toEqual({ default: { running: 1, waiting: 0 } });
			held.release();
			expect(await answer).toBe('Working. Late answer');
		} finally {
			jest.useRealTimers();
		}
	});

	it('leaves no command running once the app closes', () => {
		const terminate = jest.spyOn(registry, 'terminate');
		agent.destroy();
		expect(terminate).toHaveBeenCalledWith();
		terminate.mockRestore();
	});

	it('changes with a pick in the chat, and for new chats too', async () => {
		setHarness();
		const sessionId = randomUUID();
		model(async function* () {
			yield { type: 'model_call_delta', delta: 'From a model' };
		});
		await send('Hello', { sessionId, pickModel: true });
		expect(agent.setSessionHarness(sessionId, { id: 'claude', modelId: 'opus' })).toBe(true);
		await send('Now you', { sessionId });
		expect(coder.turns[0].request).toMatchObject({ modelId: 'opus' });
		expect(getHarness()).toEqual({ id: 'claude', modelId: 'opus' });

		agent.setSessionModel(sessionId, { providerId: 'openai', modelId: 'gpt-5' });
		await send('Back to the model', { sessionId });
		expect(coder.turns).toHaveLength(1);
	});

	it('is never a coding agent in an anonymous chat, a sealed case or a chat from a chat app of the user', async () => {
		const [anonymous, sealed, channel] = [randomUUID(), randomUUID(), randomUUID()];
		setAnonymous(anonymous, sessions, true);
		channelRecord('telegram', (record) => Object.assign(record, { session: channel, chats: { [channel]: '42' }, links: { 42: { name: 'Ann', since: '' } } }));
		model(async function* () {
			yield { type: 'model_call_delta', delta: 'From a model' };
		});
		for (const [sessionId, workspace] of [[anonymous, 'default'], [sealed, CASE], [channel, 'default']] as const)
			await withinWorkspace(workspace, async () => {
				expect(agent.setSessionHarness(sessionId, { id: 'claude' })).toBe(false);
				expect(agent.shownModel(sessionId).agents).toBeUndefined();
				expect(await send('Hello', { sessionId })).toBe('From a model');
			});
		expect(coder.turns).toEqual([]);
		channelRecord('telegram', (record) => Object.assign(record, { session: undefined, chats: {} }));
	});

	it('is the coding agent set for the channel in a chat from a chat app, which works there unasked', async () => {
		const channel = randomUUID();
		channelRecord('telegram', (record) =>
			Object.assign(record, { session: channel, chats: { [channel]: '42' }, links: { 42: { name: 'Ann', since: '' } }, harness: { id: 'claude', toolMode: 'auto' } })
		);
		await send('From my phone', { sessionId: channel, writtenAt: 1 });
		expect(coder.turns[0].request.settings).toMatchObject({ toolMode: 'auto' });
		expect(coder.turns[0].request.system).toContain('through a chat app');
		expect(agent.getSessionSnapshot(channel).channel).toBe(true);

		coder.turns.length = 0;
		model(async function* () {
			yield { type: 'model_call_delta', delta: 'From a model' };
		});
		await withinWorkspace(CASE, () => send('From my phone', { sessionId: channel, writtenAt: 1 }));
		expect(coder.turns).toEqual([]);
		channelRecord('telegram', (record) => Object.assign(record, { session: undefined, chats: {}, harness: undefined }));
	});
});

describe('what a run on a model is given', () => {
	const PHONE = randomUUID();
	const staff = { tool: jest.fn(() => ({ id: 'bot' })), board: () => [{ id: 'board_post' }], ids: () => new Set(['bot-1']), note: () => 'Engel is at work.', asked: () => undefined, moved: jest.fn(), lead: jest.fn() };
	const linked = { session: PHONE, chats: { [PHONE]: '42' }, links: { 42: { name: 'Ann', since: '' } } };
	const channel = (more: Record<string, unknown>): unknown => channelRecord('telegram', (record) => Object.assign(record, more));
	const given = (): RunParts => (mockStream.mock.calls.at(-1)![4] as { parts: RunParts }).parts;
	const bots = (): string[] => given().own!(() => true).map(({ id }) => id).filter((id) => id.startsWith('bo'));
	const words = (): unknown => (staff.tool.mock.calls.at(-1) as unknown[])[1];

	beforeEach(() => {
		setHarness();
		agent.staff = staff as unknown as Staff;
		model(async function* () {
			yield { type: 'model_call_delta', delta: 'From a model' };
		});
	});
	afterEach(() => channel({ session: undefined, chats: {}, links: {}, skills: undefined, mcp: undefined }));

	it('has the bots, but not in an anonymous chat', async () => {
		await send('Hello');
		expect(bots()).toEqual(['bot', 'board_post']);
		expect(given().note!(() => true)).toContain('Engel is at work.');

		const anonymous = randomUUID();
		setAnonymous(anonymous, sessions, true);
		await send('Hello', { sessionId: anonymous });
		expect(bots()).toEqual([]);
		expect(given().note!(() => true)).not.toContain('Engel is at work.');
		expect(given().note!(() => true)).toContain('This chat is anonymous');
	});

	it('takes only what the user wrote at a window as their word', async () => {
		fs.mkdirSync(path.dirname(providersStorePath), { recursive: true });
		fs.writeFileSync(providersStorePath, '{}');
		setProvider({ id: 'custom', name: 'Example', apiKey: 'key', baseUrl: 'https://models.example' }, 'models');
		const heard = async (options: Partial<AgentSendOptions>): Promise<unknown> => {
			await send('Hello', { providerId: 'custom', modelId: 'example', ...options });
			bots();
			return words();
		};
		expect(await heard({ windowId: 1 })).toBe(true);
		expect(await heard({ windowId: 1, internal: 'The build is done.' })).toBe(false);
		expect(await heard({})).toBe(false);
	});

	it('asks nothing in a chat from a chat app, as long as its sender is linked', async () => {
		channel({ ...linked, skills: [], mcp: ['notes'] });
		await send('Hello', { sessionId: PHONE, writtenAt: 1 });
		expect(given()).toMatchObject({ unattended: true, security: { granted: true }, without: ['skill'], skills: [], mcp: ['notes'] });
		bots();
		expect(words()).toBe(true);

		channel({ links: {} });
		await send('Hello', { sessionId: PHONE, writtenAt: 1 });
		expect(given()).not.toHaveProperty('security');
		expect(given()).not.toHaveProperty('unattended');
		bots();
		expect(words()).toBe(false);
	});

	it('takes no report for the word of the user, and says which workspace it is about', async () => {
		channel(linked);
		await withinWorkspace(PROJECT, () => send('', { sessionId: PHONE, internal: 'The build is done.' }));
		bots();
		expect(words()).toBe(false);
		expect(staff.moved).not.toHaveBeenCalled();
		expect(JSON.stringify(mockStream.mock.calls.at(-1)![2])).toContain('This is about work in the workspace \\"Project\\"');
	});

	it('tells the next chat of a channel what the bots still do for the last one, but nothing of a sealed case', async () => {
		channel({ ...linked, chats: { [PHONE]: '42', before: '42' } });
		await send('Hello', { sessionId: PHONE, writtenAt: 1 });
		expect(staff.moved).toHaveBeenCalledWith(expect.any(Function), PHONE);
		const moves = staff.moved.mock.calls[0][0] as (from: string, workspace: string) => boolean;
		expect([moves('before', PROJECT), moves('before', CASE), moves('of-the-desk', PROJECT)]).toEqual([true, false, false]);
	});

	it('lists the chats a deleted bot was handed only among all', () => {
		const session = randomUUID();
		startInfo(sessions, session, { workspace: 'default', bot: 'gone', program: 'claude', delegatedBy: 'main' });
		expect(agent.listSessions()).toEqual([]);
		expect(agent.listSessions('all').map(({ id }) => id)).toEqual([session]);
	});
});

describe('a run on a model', () => {
	beforeEach(() => setHarness());

	it('ends after eleven minutes without a sign of life, and starts the time over on each one', async () => {
		jest.useFakeTimers();
		try {
			let step = (): void => undefined;
			let reason: unknown;
			model(async function* (signal) {
				yield { type: 'model_call_delta', delta: 'One. ' };
				await new Promise<void>((resolve) => (step = resolve));
				yield { type: 'model_call_delta', delta: 'Two.' };
				await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()));
				reason = signal.reason;
				throw signal.reason;
			});
			const answer = send('Take your time').catch((error: Error) => error);
			await jest.advanceTimersByTimeAsync(10 * 60_000);
			step();
			await jest.advanceTimersByTimeAsync(10 * 60_000);
			expect(reason).toBeUndefined();
			await jest.advanceTimersByTimeAsync(60_000);
			expect(reason).toMatchObject({ name: 'TimeoutError' });
			expect(await answer).toBeInstanceOf(Error);
		} finally {
			jest.useRealTimers();
		}
	});

	it('refuses a message from a window when its provider is not set up, and says which', async () => {
		await expect(send('Hello', { windowId: 1, streamEvent: () => undefined })).rejects.toThrow('openai');
		expect(mockStream).not.toHaveBeenCalled();
		expect(agent.listSessions()).toEqual([]);
	});

	it('tells the window that a message that never reached the model is not kept', async () => {
		const events: AgentResponseEvent[] = [];
		model(async function* () {
			yield { type: 'run_finished', result: { text: '', stopReason: 'error' } } as Partial<RuntimeEvent>;
		});
		mockStream.mockImplementationOnce((_config, session: { pendingMessages?: unknown[] }) => {
			session.pendingMessages = [{ role: 'user', content: [{ type: 'text', text: 'With a picture' }] }];
			return (async function* () {
				yield { type: 'run_finished', result: { text: '', stopReason: 'error' } };
			})();
		});
		await send('With a picture', { streamEvent: (event) => events.push(event) });
		await send('Plain', { streamEvent: (event) => events.push(event) });
		expect(events.filter((event) => event.type === 'run_finished').map((event) => 'unsaved' in event && event.unsaved === true)).toEqual([true, false]);
	});

	it('is not kept when it failed before the model took the message, and is answered again without a second copy of it', async () => {
		const sessionId = randomUUID();
		model(async function* () {
			yield* [];
			throw new Error('The key was refused.');
		});
		await expect(send('With a picture', { sessionId, draft: true })).rejects.toThrow('The key was refused.');
		expect(texts(sessionId)).toEqual([]);
		model(async function* () {
			yield { type: 'model_call_delta', delta: 'From a model' };
		});
		await send('With a picture', { sessionId, draft: true });
		await send('With a picture', { sessionId, reuseLastUserMessage: true });
		expect(texts(sessionId)).toEqual(['With a picture']);
	});

	it('ends when its chat is cleared from elsewhere', async () => {
		const sessionId = randomUUID();
		let signal: AbortSignal | undefined;
		model(async function* (given) {
			signal = given;
			await new Promise<void>((resolve) => given.addEventListener('abort', () => resolve()));
			yield* [];
			throw given.reason;
		});
		const answer = send('Hello', { sessionId }).catch((error: Error) => error);
		await until(() => signal);
		agent.sessions.invalidate(messagesFile(sessions, sessionId));
		expect(await answer).toBeInstanceOf(Error);
		expect(signal?.aborted).toBe(true);
	});

	it('finds a place beside the background tasks that took all others', async () => {
		const ends: (() => void)[] = [];
		model(async function* () {
			await new Promise<void>((resolve) => ends.push(resolve));
			yield* [];
		});
		const all = ['One', 'Two', 'Three'].map((message) => agent.send(message, 'tasks', { type: 'background' }));
		await until(() => ends.length === 3);
		all.push(send('A chat'));
		await until(() => ends.length === 4);
		for (const end of ends) end();
		await Promise.all(all);
		expect(mockStream.mock.calls.at(-1)![2]).toMatchObject({ message: 'A chat' });
	});

	it('shows no window a key of the user, nor keeps it in the chat', async () => {
		fs.mkdirSync(path.dirname(providersStorePath), { recursive: true });
		fs.writeFileSync(providersStorePath, '{}');
		setProvider({ id: 'custom', name: 'Example', apiKey: 'sk-live-0123456789', baseUrl: 'https://models.example' }, 'models');
		const events: AgentResponseEvent[] = [];
		model(async function* () {
			yield { type: 'model_call_delta', delta: 'It is sk-live-0123456789.' };
		});
		const sessionId = randomUUID();
		await send('Is sk-live-0123456789 my key?', { sessionId, streamEvent: (event) => events.push(event) });
		expect(fs.readFileSync(messagesFile(sessions, sessionId), 'utf8')).toContain(`Is ${'*'.repeat(18)} my key?`);
		expect(JSON.stringify(events)).toContain(`It is ${'*'.repeat(18)}.`);
		expect(JSON.stringify(events)).not.toContain('sk-live');
	});

	it('is stopped with every other one when the app closes', async () => {
		const reasons: string[] = [];
		model(async function* (signal) {
			await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()));
			reasons.push((signal.reason as Error).name);
			yield* [];
		});
		const runs = [send('One'), send('Two')];
		await until(() => mockStream.mock.calls.length === 2);
		expect(agent.unfinishedChatRuns).toBe(2);
		agent.cancelAll();
		expect(agent.unfinishedChatRuns).toBe(0);
		await Promise.all(runs);
		expect(reasons).toEqual(['AbortError', 'AbortError']);
	});
});
