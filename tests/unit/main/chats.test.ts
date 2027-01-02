import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-every-chat-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockStream = jest.fn();
jest.mock('../../../src/main/agent/runner/run_stream', () => ({ stream: (...args: unknown[]) => mockStream(...args) }));
jest.mock('../../../src/main/bots/awake', () => ({ stayAwake: jest.fn() }));
jest.mock('../../../src/main/providers/restrict', () => ({ restrictProviderPermissions: jest.fn() }));

import { Agent } from '../../../src/main/agent/agent';
import { setDefaultModel } from '../../../src/main/agent/agent_store';
import type { ExecSandbox } from '../../../src/main/agent/sandbox';
import { registry } from '../../../src/main/agent/tools/core/process';
import { infoFile } from '../../../src/main/agent/session/session_info_file';
import { pendingBots } from '../../../src/main/agent/session/session_pending_bots';
import type { RunSignal, RuntimeInput, SessionState } from '../../../src/main/agent/types';
import { loadNotes } from '../../../src/main/bots/board/load';
import { saveNotes } from '../../../src/main/bots/board/save';
import { createBot } from '../../../src/main/bots/create';
import { BotHarness } from '../../../src/main/bots/harness';
import { noteSession } from '../../../src/main/bots/handoff';
import { botMemory } from '../../../src/main/bots/memory';
import { botNotes } from '../../../src/main/bots/notes';
import { sessionBot } from '../../../src/main/bots/session';
import { EveryChat } from '../../../src/main/chats';
import { board, emit } from '../../../src/main/events';
import { memories } from '../../../src/main/memory/all';
import { dropMemory } from '../../../src/main/memory/drop';
import { memoryFor } from '../../../src/main/memory/for';
import { finishRun, forgetRuns, listRuns, startRun } from '../../../src/main/runs';
import { setProvider } from '../../../src/main/settings_store';
import { resolveWorkspace } from '../../../src/main/workspaces/resolve';
import { setSealed } from '../../../src/main/workspaces/seal';
import { sealedWorkspace } from '../../../src/main/workspaces/sealed';
import { withinWorkspace } from '../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../src/main/workspaces/write';

const PROJECT = randomUUID();
const { sessions } = resolveWorkspace('default');
const turns: { session: string; input: RuntimeInput; end: () => void }[] = [];
let agent: Agent;
let bots: BotHarness;
let chats: EveryChat;

const bot = (): string => createBot({ name: `Ada ${randomUUID().slice(0, 4)}`, description: 'Writes code.', avatar: { from: '#112233', to: '#112233', angle: 0, shadow: 'none' } } as never).id;
const turnIn = (session: string) => turns.find((turn) => turn.session === session)!;
async function start(kind: 'main' | 'bot', windowId = 1, workspace = 'default'): Promise<{ session: string; done: Promise<unknown> }> {
	const session = randomUUID();
	if (kind === 'bot') pendingBots.set(session, withinWorkspace(workspace, bot));
	const run = withinWorkspace(workspace, () => (kind === 'bot' ? bots : agent).send('Hello', 'main', { type: 'default', sessionId: session, windowId, streamEvent: () => undefined }));
	await Promise.race([run, until(() => turnIn(session))]);
	return { session, done: run.catch(() => undefined) };
}
const until = async (ready: () => unknown): Promise<void> => {
	for (const end = Date.now() + 3_000; !ready(); await new Promise((resolve) => setImmediate(resolve)))
		if (Date.now() > end) throw new Error('It never happened.');
};
const folder = (session: string): boolean => fs.existsSync(path.join(sessions, session));

beforeEach(() => {
	fs.rmSync(sessions, { recursive: true, force: true });
	fs.mkdirSync(path.join(root, 'project'), { recursive: true });
	writeWorkspaces([{ id: PROJECT, name: 'Project', folder: path.join(root, 'project') }]);
	setProvider({ id: 'custom', name: 'Example', apiKey: 'key', baseUrl: 'https://models.example' }, 'models');
	setDefaultModel({ providerId: 'custom', modelId: 'example-model' });
	turns.length = 0;
	mockStream.mockImplementation(async function* (_config: unknown, session: SessionState, input: RuntimeInput, signal: AbortSignal) {
		await new Promise<void>((end) => {
			turns.push({ session: session.id, input, end });
			signal.addEventListener('abort', () => end(), { once: true });
		});
		yield { type: 'run_finished', result: { text: 'Done.', model: '', toolCalls: [], numTurns: 1, subtype: 'success', sessionId: session.id, stopReason: signal.aborted ? 'cancelled' : 'end_turn' } };
	});
	agent = new Agent({ reset: jest.fn() } as unknown as ExecSandbox, undefined, undefined);
	bots = new BotHarness(agent);
	agent.staff = bots;
	chats = new EveryChat(agent, bots);
});
afterEach(async () => {
	agent.cancelAll();
	bots.cancelAll();
	await new Promise((resolve) => setImmediate(resolve));
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

it('finds the side a chat and a run belong to', async () => {
	const main = await start('main');
	const own = await start('bot');
	expect(chats.of(main.session)).toBe(agent);
	expect(chats.of(own.session)).toBe(bots);
	expect(chats.run(turnIn(main.session).input.runId!)).toBe(agent);
	expect(chats.run(turnIn(own.session).input.runId!)).toBe(bots);
	expect(chats.run(randomUUID())).toBeUndefined();
});

it('counts the work of both sides together, workspace by workspace', async () => {
	await start('main');
	await start('bot');
	await start('bot', 1, PROJECT);
	expect(chats.listActivity()).toEqual({ default: { running: 2, waiting: 0 }, [PROJECT]: { running: 1, waiting: 0 } });
});

it('tells of the runs of both sides through one listener', async () => {
	const heard: RunSignal[] = [];
	chats.onRun = (signal) => heard.push(signal);
	const main = await start('main');
	const own = await start('bot');
	expect(heard.filter(({ phase }) => phase === 'started').map(({ sessionId }) => sessionId)).toEqual([main.session, own.session]);
});

it('stops the work a window started on both sides, and leaves the other windows alone', async () => {
	const closed = [await start('main', 7), await start('bot', 7)];
	const other = await start('main', 8);
	expect(chats.runsIn(7)).toBe(true);
	chats.cancelWindow(7);
	await Promise.all(closed.map(({ done }) => done));
	expect(chats.runsIn(7)).toBe(false);
	expect(chats.runsIn(8)).toBe(true);
	turnIn(other.session).end();
	await other.done;
	expect(chats.runsIn(8)).toBe(false);
});

it('deletes a chat of the main agent or of a bot, in whichever workspace it is, and no other', async () => {
	const main = await start('main');
	const own = await start('bot', 1, PROJECT);
	const kept = await start('bot');
	for (const { session, done } of [main, own, kept]) {
		turnIn(session).end();
		await done;
	}
	expect(chats.listSessions().map(({ id }) => id).sort()).toEqual([main.session, kept.session].sort());
	expect([main, own, kept].map(({ session }) => folder(session))).toEqual([true, true, true]);
	await chats.deleteSession(main.session);
	await chats.deleteSession(own.session);
	expect([main, own, kept].map(({ session }) => folder(session))).toEqual([false, false, true]);
	expect(chats.listSessions().map(({ id }) => id)).toEqual([kept.session]);
});

describe('what is kept of a chat outside its own folder', () => {
	const command = (id: string, chatId: string, running = false, workspaceId = PROJECT): void => {
		startRun({ id, command: 'npm test', workdir: root, workspaceId, chatId, source: 'interactive', startedAt: new Date().toISOString() }, { stop: jest.fn(), output: () => 'passed' });
		if (running) registry.register({ id, scope: { ownerId: 'main', source: 'interactive', sessionId: chatId }, exited: false, child: { kill: jest.fn() } } as never);
		else finishRun(id, 0, null);
	};
	const commands = (): string[] => listRuns().map(({ id, workspaceId }) => `${id} in ${workspaceId}`).sort();
	const ended = async (kind: 'main' | 'bot'): Promise<string> => {
		const { session, done } = await start(kind, 1, PROJECT);
		turnIn(session).end();
		await done;
		return session;
	};
	const transcripts = (session: string): string[] => {
		const bot = sessionBot(sessions, session)?.id;
		return [resolveWorkspace(PROJECT), sealedWorkspace(PROJECT)].map((workspace) => path.join((bot ? botMemory(workspace, bot) : workspace).memory, `${session}.md`));
	};
	const write = (files: string[]): void => {
		for (const file of files) {
			fs.mkdirSync(path.dirname(file), { recursive: true });
			fs.writeFileSync(file, 'What was said.');
		}
	};

	beforeEach(() => {
		agent = new Agent({ reset: jest.fn() } as unknown as ExecSandbox, memoryFor, undefined);
		bots = new BotHarness(agent, memoryFor);
		agent.staff = bots;
		chats = new EveryChat(agent, bots);
	});
	afterEach(async () => {
		for (const { id, chatId } of listRuns()) {
			registry.remove(id);
			forgetRuns(chatId);
		}
		for (const place of [...memories.keys()]) await dropMemory(place);
	});

	it.each([
		['main', 'deleteSession'],
		['main', 'clearMessages'],
		['bot', 'deleteSession'],
		['bot', 'clearMessages'],
	] as const)('goes with it (a chat of %s, %s)', async (kind, way) => {
		const session = await ended(kind);
		const other = await ended(kind);
		const [gone, kept] = [transcripts(session), transcripts(other)];
		write([...gone, ...kept]);
		saveNotes([session, other].map((chat) => ({ id: chat, workspace: PROJECT, from: 'main', text: 'Look.', at: '', bots: ['x'], chain: [], reads: { x: { state: 'done', session: chat, report: 'It is Rossi.', at: '' } } })));
		for (const chat of [session, other]) {
			emit('bot.finished', 'bot/x', { bot: 'x', session: chat, workspaceId: PROJECT, chain: [], durationMs: 1, report: 'It is Rossi.' });
			command(`over-${chat}`, chat);
		}
		await withinWorkspace(PROJECT, () => chats[way](session));
		expect([...gone, ...kept].map((file) => fs.existsSync(file))).toEqual([false, false, true, true]);
		expect(loadNotes().map(({ reads }) => reads.x.report)).toEqual([undefined, 'It is Rossi.']);
		const told = [...board().values()].map(({ chatId }) => chatId);
		expect(told).toContain(other);
		expect(told).not.toContain(session);
		expect(commands()).toEqual([`over-${other} in ${PROJECT}`]);
	});

	it('leaves a command that still runs to be stopped when the chat is cleared', async () => {
		const session = await ended('main');
		command('over', session);
		command('live', session, true);
		await withinWorkspace(PROJECT, () => chats.clearMessages(session));
		expect(commands()).toEqual([`live in ${PROJECT}`]);
		await withinWorkspace(PROJECT, () => chats.deleteSession(session));
		expect(commands()).toEqual([]);
	});

	it.each(['into', 'out of'])('leaves the memory it leaves, and its commands go along, when it moves %s a sealed case', async (way) => {
		setSealed(PROJECT, true);
		const [from, to] = way === 'into' ? ['default', PROJECT] : [PROJECT, 'default'];
		const { session, done } = await start('main', 1, from);
		turnIn(session).end();
		await done;
		const [shared, sealed] = [resolveWorkspace('default'), resolveWorkspace(PROJECT)].map(({ memory }) => path.join(memory, `${session}.md`));
		write([shared, sealed]);
		command('over', session, false, from);
		await withinWorkspace(from, () => chats.of(session).moveSession(session, to));
		expect([shared, sealed].map((file) => fs.existsSync(file))).toEqual(way === 'into' ? [false, true] : [true, false]);
		expect(commands()).toEqual([`over in ${to}`]);
		expect([...board().values()].some(({ chatId }) => chatId === session)).toBe(way === 'out of');
	});

	it('takes the line of a cleared terminal chat out of the notes of its bot', async () => {
		const [session, other] = [await ended('bot'), await ended('bot')];
		const owner = sessionBot(sessions, session)!;
		const info = infoFile(sessions, session);
		fs.writeFileSync(info, JSON.stringify({ ...JSON.parse(fs.readFileSync(info, 'utf8')), terminal: { program: 'claude' } }));
		for (const chat of [session, other]) noteSession(botNotes(owner), chat, { program: 'claude', asked: 'Fix it.', reply: 'Fixed.', closed: true });
		await withinWorkspace(PROJECT, () => chats.clearMessages(session));
		const notes = fs.readFileSync(path.join(botNotes(owner), 'sessions.md'), 'utf8');
		expect(notes).toContain(other);
		expect(notes).not.toContain(session);
	});
});

it('tells the bot side of a deleted chat, so work it handed on wakes nobody', async () => {
	const hush = jest.spyOn(bots, 'hush');
	const main = await start('main');
	turnIn(main.session).end();
	await main.done;
	await chats.deleteSession(main.session);
	expect(hush).toHaveBeenCalledWith(main.session);
});

it('goes on with a chat on its own side once the work it waited for ended', async () => {
	const own = await start('bot');
	turnIn(own.session).end();
	await own.done;
	turns.length = 0;
	const woken = chats.wake(own.session, 'The build is done.', () => undefined);
	await until(() => turnIn(own.session));
	expect(turnIn(own.session).input).toMatchObject({ message: '', messages: [{ role: 'system', content: 'The build is done.' }] });
	expect(bots.listActivity()).toEqual({ default: { running: 1, waiting: 0 } });
	turnIn(own.session).end();
	await woken;
});
