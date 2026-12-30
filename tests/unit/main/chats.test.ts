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
import { pendingBots } from '../../../src/main/agent/session/session_pending_bots';
import type { RunSignal, RuntimeInput, SessionState } from '../../../src/main/agent/types';
import { createBot } from '../../../src/main/bots/create';
import { BotHarness } from '../../../src/main/bots/harness';
import { EveryChat } from '../../../src/main/chats';
import { setProvider } from '../../../src/main/settings_store';
import { resolveWorkspace } from '../../../src/main/workspaces/resolve';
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
