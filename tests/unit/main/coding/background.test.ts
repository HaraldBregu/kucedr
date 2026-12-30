import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CodingSessions, type BotChat } from '../../../../src/main/coding/background';
import type { Coder } from '../../../../src/main/coding/coding';
import type { CodingResponseEvent, CodingRunRequest, CodingRunResult } from '../../../../src/shared/coding_types';

let mockLocked = false;
jest.mock('../../../../src/main/vault/locked', () => ({ isVaultLocked: () => mockLocked }));

const roots: string[] = [];

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
	jest.useRealTimers();
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
	let count = 0;
	const ends: (() => void)[] = [];
	const coder = {
		signedInHarnesses: () => [{ id: 'claude', type: 'claude', name: 'Claude' }],
		getSettings: () => ({
			runtime: 'claude',
			modelId: 'model',
			thinkingLevel: 'medium',
			toolMode: 'coding',
		}),
		listHarnesses: () => [],
		cancel: jest.fn(),
		send: (
			_owner: number,
			runId: string,
			_request: unknown,
			emit: (event: CodingResponseEvent) => void
		) => {
			emit({
				type: 'status',
				status: 'started',
				runId,
				sessionId: `s${++count}`,
				projectId: 'p',
			} as CodingResponseEvent);
			return new Promise<CodingRunResult>((resolve) =>
				ends.push(() => resolve({ projectId: 'p', sessionId: `s${count}`, output: '' }))
			);
		},
	};
	const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'coding-claim-')));
	roots.push(root);
	const sessions = new CodingSessions(coder as unknown as Coder, path.join(root, 'saved', 'activity.json'));
	const folder = (name: string): string => {
		const made = path.join(root, name);
		mkdirSync(made, { recursive: true });
		return made;
	};
	return { sessions, root, folder, ends };
}

it('queues a writing session in a sibling folder of the same git repository until the first ends', async () => {
	const { sessions, folder, ends } = fixture();
	folder('repo/.git');
	const first = await sessions.start('chat', { folder: folder('repo/a'), task: 'one', workspaceId: 'w' });
	await expect(
		sessions.start('chat', { folder: folder('repo/b'), task: 'two', workspaceId: 'w' })
	).resolves.toMatchObject({ status: 'queued', waitsFor: first.session });
	await expect(
		sessions.start('chat', {
			folder: folder('repo/b'),
			task: 'two',
			review: true,
			workspaceId: 'w',
		})
	).resolves.toMatchObject({ status: 'queued', waitsFor: first.session });
	ends[0]();
	for (let tick = 0; tick < 10; tick += 1) await Promise.resolve();
	expect(sessions.activity().sessions.map((entry) => entry.status).sort()).toEqual(['idle', 'queued', 'running']);
});

it('lets read-only sessions share a repository and lets separate repositories run side by side', async () => {
	const { sessions, folder } = fixture();
	folder('repo/.git');
	folder('other/.git');
	await sessions.start('chat', {
		folder: folder('repo/a'),
		task: 'one',
		review: true,
		workspaceId: 'w',
	});
	await expect(
		sessions.start('chat', {
			folder: folder('repo/b'),
			task: 'two',
			review: true,
			workspaceId: 'w',
		})
	).resolves.toMatchObject({ status: 'running' });
	await expect(
		sessions.start('chat', { folder: folder('other'), task: 'three', workspaceId: 'w' })
	).resolves.toMatchObject({ status: 'running' });
});

it('names the writing session that holds a path, and not a read-only one or one of another workspace', async () => {
	const { sessions, folder } = fixture();
	const writing = folder('writing');
	const review = folder('review');
	const elsewhere = folder('elsewhere');
	const { session } = await sessions.start('chat', { folder: writing, task: 'one', workspaceId: 'w' });
	await sessions.start('chat', { folder: review, task: 'two', review: true, workspaceId: 'w' });
	await sessions.start('chat', { folder: elsewhere, task: 'three', workspaceId: 'other' });
	expect(sessions.holder('w', [path.join(writing, 'src', 'new.ts')])).toEqual({
		session,
		folder: writing,
	});
	expect(sessions.holder('w', [path.join(review, 'file.ts')])).toBeUndefined();
	expect(sessions.holder('w', [path.join(elsewhere, 'file.ts')])).toBeUndefined();
});

interface Turn {
	readonly runId: string;
	readonly request: CodingRunRequest;
	readonly held?: { readonly attach: boolean; readonly tools?: object };
	readonly tell: (event: object) => void;
	readonly end: (output?: string) => void;
	readonly fail: (message: string) => void;
}

function agents() {
	const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'coding-turns-')));
	roots.push(root);
	const file = path.join(root, 'saved', 'activity.json');
	const turns: Turn[] = [];
	const refuse: string[] = [];
	const coder = {
		signedInHarnesses: () => [
			{ id: 'claude', type: 'claude', name: 'Claude' },
			{ id: 'codex', type: 'codex', name: 'Codex' },
		],
		getSettings: (runtime = 'claude') => ({ runtime, providerId: 'p', modelId: 'model', thinkingLevel: 'medium', toolMode: 'coding' }),
		listModels: async () => ({ providers: [{ id: 'p', name: 'P', configured: true, models: [{ id: 'model', name: 'Model' }, { id: 'other', name: 'Other' }] }] }),
		send: (_owner: number, runId: string, request: CodingRunRequest, emit: (event: CodingResponseEvent) => void, held?: Turn['held']) => {
			if (refuse.length) return Promise.reject(new Error(refuse.shift()));
			const context = { runId, projectId: 'project', sessionId: request.sessionId! };
			const tell = (event: object): void => emit({ ...event, ...context } as CodingResponseEvent);
			return new Promise<CodingRunResult>((resolve, reject) => {
				turns.push({ runId, request, held, tell, end: (output = '') => resolve({ ...context, output }), fail: (message) => reject(new Error(message)) });
				tell({ type: 'status', status: 'started' });
			});
		},
		cancel: jest.fn((runId: string) => {
			const turn = turns.find((item) => item.runId === runId);
			turn?.tell({ type: 'status', status: 'cancelled' });
			turn?.fail('aborted');
			return turn !== undefined;
		}),
		steer: jest.fn(async (..._args: unknown[]) => true),
		respond: jest.fn((..._args: unknown[]) => true),
		deleteSession: jest.fn(async () => true),
		dropSession: jest.fn(async (_id: string) => false),
		hasSession: jest.fn((_id: string) => true),
		holds: jest.fn((_runId: string) => false),
		endHeld: jest.fn(),
	};
	const open = (): CodingSessions => new CodingSessions(coder as unknown as Coder, file);
	const sessions = open();
	const settled = jest.fn();
	sessions.onSettled = settled;
	const folder = (name: string): string => {
		const made = path.join(root, name);
		mkdirSync(made, { recursive: true });
		return made;
	};
	const status = (of = sessions): Record<string, string> => Object.fromEntries(of.activity().sessions.map((entry) => [entry.task, entry.status]));
	return { sessions, coder, turns, refuse, settled, folder, file, open, status, root };
}
const settle = async (): Promise<void> => {
	for (let tick = 0; tick < 30; tick += 1) await Promise.resolve();
};
const later = (ms: number): Promise<void> => jest.advanceTimersByTimeAsync(ms);
const permission = (requestId: string, input: object): object => ({ type: 'interaction', requestId, kind: 'permission', toolName: 'Bash', input });

describe('starting a session', () => {
	it('is refused in the home folder, one that holds it, for a model the agent has not and for one not signed in', async () => {
		const { sessions, folder, turns, status } = agents();
		const start = (more: object): Promise<unknown> => sessions.start('chat', { folder: folder('a'), task: 'one', ...more });
		for (const wide of [os.homedir(), path.dirname(os.homedir()), path.parse(os.homedir()).root]) await expect(start({ folder: wide })).rejects.toThrow();
		await expect(start({ model: 'gone' })).rejects.toThrow('Claude does not offer the model gone. Pick another one.');
		await expect(start({ name: 'pi' })).rejects.toThrow('No signed-in agent named pi');
		expect(turns).toEqual([]);
		expect(status()).toEqual({});
	});

	it('lets a review only read, whatever was asked, and another ask or not as it was told', async () => {
		const { sessions, folder, turns } = agents();
		await sessions.start('chat', { folder: folder('a'), task: 'one', review: true, toolMode: 'auto' });
		await sessions.start('chat', { folder: folder('b'), task: 'two', toolMode: 'auto', name: 'codex', model: 'other', effort: 'high' });
		await sessions.start('chat', { folder: folder('c'), task: 'three' });
		expect(turns.map(({ request }) => request.settings)).toMatchObject([
			{ runtime: 'claude', toolMode: 'read-only' },
			{ runtime: 'codex', toolMode: 'auto', modelId: 'other', thinkingLevel: 'high' },
			{ runtime: 'claude', toolMode: 'coding', modelId: 'model', thinkingLevel: 'medium' },
		]);
		expect(sessions.agents().map(({ name, running }) => [name, running])).toEqual([['claude', 2], ['codex', 1]]);
	});
});

describe('the end of a session', () => {
	it('is told to its chat once, with what the others of the chat still do', async () => {
		const { sessions, folder, turns, settled } = agents();
		const one = await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		const two = await sessions.start('chat', { folder: folder('b'), task: 'two', workspaceId: 'w' });
		turns[0].tell({ type: 'text-delta', delta: 'Fixed.' });
		turns[0].tell({ type: 'tool-end', toolCallId: 't', toolName: 'Edit', isError: false, paths: [path.join(folder('a'), 'src', 'x.ts'), 'y.ts'] });
		turns[0].tell({ type: 'usage', inputTokens: 10, outputTokens: 5, cost: 0.2 });
		turns[0].tell({ type: 'usage', inputTokens: 0, outputTokens: 0 });
		turns[0].end('Fixed.');
		await later(999);
		expect(settled).not.toHaveBeenCalled();
		await later(5000);
		expect(settled).toHaveBeenCalledTimes(1);
		const [chat, workspace, report] = settled.mock.calls[0];
		expect([chat, workspace]).toEqual(['chat', 'w']);
		expect(report).toContain(`still running or queued: ${two.session}.`);
		expect(JSON.parse(report.slice(report.indexOf('Result: ') + 8))).toMatchObject({
			session: one.session,
			status: 'idle',
			text: 'Fixed.',
			changedFiles: [path.join('src', 'x.ts'), 'y.ts'],
			events: [`changed ${path.join('src', 'x.ts')}, y.ts`],
			usage: { inputTokens: 10, outputTokens: 5, cost: 0.2, billing: 'external' },
		});
	});

	it('is told with the reason when it failed', async () => {
		const { sessions, folder, turns, settled } = agents();
		await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		turns[0].fail('No credit.');
		await later(1000);
		expect(settled.mock.calls[0][2]).toContain('"status":"failed"');
		expect(settled.mock.calls[0][2]).toContain('"error":"No credit."');
	});

	it('wakes no chat when the user stopped it or deleted the chat', async () => {
		const { sessions, folder, turns, settled, status } = agents();
		const one = await sessions.start('chat', { folder: folder('a'), task: 'one' });
		await sessions.start('gone', { folder: folder('b'), task: 'two' });
		expect(sessions.stopSession(one.session)).toBe(true);
		sessions.detachChat('gone');
		turns[1].end('Done.');
		await later(5000);
		expect(status()).toEqual({ one: 'cancelled', two: 'idle' });
		expect(settled).not.toHaveBeenCalled();
		expect(sessions.stopSession(one.session)).toBe(false);
	});

	it('comes to a review after half an hour and to no writing session', async () => {
		const { sessions, folder, coder, status } = agents();
		await sessions.start('chat', { folder: folder('a'), task: 'one', review: true });
		await sessions.start('chat', { folder: folder('b'), task: 'two' });
		await later(30 * 60_000 - 1);
		expect(coder.cancel).not.toHaveBeenCalled();
		await later(1);
		expect(status()).toEqual({ one: 'cancelled', two: 'running' });
		expect(sessions.activity().sessions.find((entry) => entry.task === 'one')!.error).toContain('30');
	});
});

describe('what an agent asks', () => {
	it('waits for the user, and each answer goes to the run that asked', async () => {
		const { sessions, folder, turns, coder, status } = agents();
		const asked = jest.fn();
		sessions.onApproval = asked;
		const rests: string[] = [];
		sessions.waits.add(() => rests.push(...sessions.activity().approvals.map(({ requestId }) => requestId)));
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		turns[0].tell(permission('q1', { command: 'rm -rf build' }));
		expect(rests).toEqual(['q1']);
		turns[0].tell(permission('q2', { command: ['git', 'push'] }));
		expect(status()).toEqual({ one: 'waiting' });
		expect(asked.mock.calls.map(([approval]) => approval.summary)).toEqual(['rm -rf build', 'git push']);
		expect(sessions.activity().approvals[0]).toEqual({ requestId: 'q1', session, harness: 'Claude', folder: folder('a'), toolName: 'Bash', summary: 'rm -rf build' });
		expect(sessions.respond('q1', false)).toBe(true);
		expect(coder.respond).toHaveBeenCalledWith(turns[0].runId, 'q1', { approved: false }, -1);
		turns[0].tell({ type: 'interaction-resolved', requestId: 'q1', approved: false });
		expect(status()).toEqual({ one: 'waiting' });
		turns[0].tell({ type: 'interaction-resolved', requestId: 'q2', approved: true });
		expect(status()).toEqual({ one: 'running' });
		expect(sessions.respond('q1', true)).toBe(false);
		expect(coder.respond).toHaveBeenCalledTimes(1);
		await expect(sessions.send('chat', 'w', session, 'Go on')).resolves.toMatchObject({ declined: ['Bash: rm -rf build'] });
	});

	it('goes back to the chat when it is a question', async () => {
		const { sessions, folder, turns, coder, status } = agents();
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		turns[0].tell({ type: 'interaction', requestId: 'q1', kind: 'input', toolName: 'ask', questions: [{ id: 'a', question: 'Which one?' }] });
		expect(coder.respond).toHaveBeenCalledWith(turns[0].runId, 'q1', { approved: false }, -1);
		expect(status()).toEqual({ one: 'running' });
		await expect(sessions.send('chat', 'w', session, 'The first')).resolves.toMatchObject({ questions: ['Which one?'] });
	});
});

describe('a message to a session', () => {
	it('corrects the running turn, or starts the next one when the turn cannot take it', async () => {
		const { sessions, folder, turns, coder } = agents();
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		await sessions.send('chat', 'w', session, 'Use tabs');
		expect(coder.steer).toHaveBeenCalledWith(turns[0].runId, 'Use tabs', -1);
		coder.steer.mockResolvedValueOnce(false);
		const next = sessions.send('chat', 'w', session, 'And test it');
		await settle();
		expect(turns).toHaveLength(1);
		turns[0].end();
		await next;
		expect(turns[1].request).toMatchObject({ projectId: 'project', sessionId: session, input: 'And test it' });
	});

	it('with a file waits for the turn to end', async () => {
		const { sessions, folder, turns, coder } = agents();
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		const image = { name: 'a.png' } as never;
		const next = sessions.send('chat', 'w', session, 'Like this', [image]);
		await settle();
		expect(coder.steer).not.toHaveBeenCalled();
		turns[0].end();
		await next;
		expect(turns[1].request).toMatchObject({ input: 'Like this', files: [image] });
	});

	it('is added to a task that has not started, and reaches none of another workspace', async () => {
		const { sessions, folder, turns } = agents();
		await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'two', workspaceId: 'w' });
		await expect(sessions.send('chat', 'w', session, 'And test it')).resolves.toMatchObject({ status: 'queued' });
		await expect(sessions.send('chat', 'other', session, 'Hi')).rejects.toThrow(session);
		turns[0].end();
		await settle();
		expect(turns[1].request.input).toBe('two\n\nAnd test it');
	});
});

describe('stopping, going on and removing', () => {
	it('takes a queued session out of the queue and runs its own task once resumed', async () => {
		const { sessions, folder, turns, status } = agents();
		await sessions.start('chat', { folder: folder('a'), task: 'one' });
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'two' });
		expect(sessions.stopSession(session)).toBe(true);
		turns[0].end();
		await settle();
		expect(status()).toEqual({ one: 'idle', two: 'cancelled' });
		await expect(sessions.resume(session)).resolves.toBe(true);
		expect(turns[1].request.input).toBe('two');
		await expect(sessions.resume(session)).resolves.toBe(false);
	});

	it('goes on with a session that was stopped in its turn', async () => {
		const { sessions, folder, turns, settled } = agents();
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		sessions.stopSession(session);
		await settle();
		await sessions.resume(session);
		expect(turns[1].request.input).toBe('Continue where you left off.');
		turns[1].end('Done.');
		await later(1000);
		expect(settled).toHaveBeenCalledTimes(1);
	});

	it('removes a session with the agent copy of it, but none that still works', async () => {
		const { sessions, folder, turns, coder, status } = agents();
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		await expect(sessions.remove(session)).rejects.toThrow();
		expect(coder.deleteSession).not.toHaveBeenCalled();
		turns[0].end();
		await settle();
		await expect(sessions.delete('other', session)).rejects.toThrow(session);
		await expect(sessions.remove(session)).resolves.toBe(true);
		expect(coder.deleteSession).toHaveBeenCalledWith('project', session);
		expect(status()).toEqual({});
		await expect(sessions.remove(session)).resolves.toBe(false);
	});

	it('goes past a queued session that cannot start to the next one', async () => {
		const { sessions, folder, turns, refuse, settled, status } = agents();
		await sessions.start('', { folder: folder('a'), task: 'one' });
		await sessions.start('chat', { folder: folder('a'), task: 'two' });
		await sessions.start('', { folder: folder('a'), task: 'three' });
		refuse.push('The folder has gone.');
		turns[0].end();
		await later(1000);
		expect(status()).toEqual({ one: 'idle', two: 'failed', three: 'running' });
		expect(settled.mock.calls.map(([, , report]) => report)).toEqual([expect.stringContaining('The folder has gone.')]);
	});
});

describe('after a restart of the app', () => {
	it('knows its sessions: what ran is stopped, what waited runs', async () => {
		const { sessions, folder, turns, open, status, settled } = agents();
		await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		await sessions.start('chat', { folder: folder('a'), task: 'two', workspaceId: 'w' });
		turns[0].tell({ type: 'tool-end', toolCallId: 't', toolName: 'Edit', isError: false, paths: ['y.ts'] });
		await sessions.start('chat', { folder: folder('b'), task: 'three', workspaceId: 'w' });
		const again = open();
		again.onSettled = settled;
		expect(status(again)).toEqual({ one: 'cancelled', two: 'running', three: 'cancelled' });
		expect(again.activity().sessions.find((entry) => entry.task === 'one')!.changedFiles).toEqual(['y.ts']);
		expect(turns.at(-1)!.request.input).toBe('two');
		await later(5000);
		expect(settled).not.toHaveBeenCalled();
	});

	it('sets a file it cannot read aside in place of writing over it', () => {
		const { open, file, status } = agents();
		const error = jest.spyOn(console, 'error').mockImplementation();
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, '[{"id":');
		expect(status(open())).toEqual({});
		expect(existsSync(file)).toBe(false);
		expect(readFileSync(`${file}.corrupt`, 'utf8')).toBe('[{"id":');
		expect(error).toHaveBeenCalledTimes(1);
		error.mockRestore();
	});

	it('leaves its file alone while the key of the vault cannot be read, and knows its sessions once it can', async () => {
		const { sessions, folder, file, open, status } = agents();
		await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		const saved = readFileSync(file, 'utf8');
		const again = open();
		mockLocked = true;
		try {
			expect(status(again)).toEqual({});
		} finally {
			mockLocked = false;
		}
		expect(readFileSync(file, 'utf8')).toBe(saved);
		expect(status(again)).toEqual({ one: 'cancelled' });
	});

	it('starts nothing beside a turn the daemon still has', async () => {
		const { sessions, folder, turns, open, coder } = agents();
		const { session } = await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		const again = open();
		coder.holds.mockImplementation((runId) => runId === turns[0].runId);
		expect(again.holds(session)).toBe(true);
		for (const next of [again.resume(session), again.message(session, 'Hi'), again.remove(session)]) await expect(next).rejects.toThrow();
		expect(turns).toHaveLength(1);
		expect(coder.deleteSession).not.toHaveBeenCalled();
		again.endHeld([session]);
		expect(coder.endHeld).toHaveBeenLastCalledWith(new Set([turns[0].runId]));
		again.endHeld();
		expect(coder.endHeld).toHaveBeenLastCalledWith(undefined);
	});
});

describe('a chat that runs on a coding agent', () => {
	const chat = (more: Partial<BotChat> = {}): BotChat => ({ text: jest.fn(), ...more });
	const never = new AbortController().signal;
	const setup = () => {
		const made = agents();
		const base = { id: 'chat-1', name: 'claude', workspaceId: 'w', folder: made.folder('a') };
		const ask = (task: string, more: object = {}, tap = chat(), signal = never): Promise<unknown> => made.sessions.turn({ ...base, task, ...more }, tap, signal);
		const run = async (task: string, more: object = {}, output = 'Done.'): Promise<CodingRunRequest> => {
			const done = ask(task, more);
			await settle();
			const turn = made.turns.at(-1)!;
			turn.end(output);
			await done;
			return turn.request;
		};
		return { ...made, ask, run };
	};

	it('gets its instructions once and after that only the new lines, with the note ahead of every task', async () => {
		const { run } = setup();
		const instructions = '# Memory\nLikes tabs.';
		const first = await run('Fix it', { instructions, note: 'It is Monday.', system: 'You are Ada.' });
		expect(first).toMatchObject({ input: '# Memory\nLikes tabs.\n\nIt is Monday.\n\nFix it', system: 'You are Ada.' });
		expect((await run('Test it', { instructions, note: 'It is Tuesday.' })).input).toBe('It is Tuesday.\n\nTest it');
		const third = await run('Ship it', { instructions: `${instructions}\nLives in Rome.`, system: 'You are Bea.', model: 'other', effort: 'high', toolMode: 'auto' });
		expect(third.input).toBe('## Memory, new since your last turn\nLives in Rome.\n\nShip it');
		expect(third).toMatchObject({ system: 'You are Bea.', modelId: 'other', thinkingLevel: 'high', toolMode: 'auto' });
	});

	it('gets the instructions again when the turn that had them failed', async () => {
		const { ask, run, turns } = setup();
		const failed = ask('Fix it', { instructions: 'Likes tabs.' });
		await settle();
		turns[0].tell({ type: 'error', message: 'No credit.' });
		turns[0].fail('No credit.');
		await expect(failed).resolves.toMatchObject({ status: 'failed', error: 'No credit.' });
		expect((await run('Again', { instructions: 'Likes tabs.' })).input).toBe('Likes tabs.\n\nAgain');
	});

	it('passes a command of the agent on as it is, and shows the answer the agent gives by itself', async () => {
		const { ask, run, turns } = setup();
		const tap = chat();
		const done = ask('/context', { instructions: 'Likes tabs.', note: 'It is Monday.' }, tap);
		await settle();
		expect(turns[0].request.input).toBe('/context');
		turns[0].end('12% used');
		await expect(done).resolves.toMatchObject({ status: 'idle', text: '12% used' });
		expect(tap.text).toHaveBeenCalledWith('12% used');
		expect((await run('Fix it', { instructions: 'Likes tabs.' })).input).toBe('Likes tabs.\n\nFix it');
	});

	it('starts anew, without the old copy, once its bot works elsewhere or on another agent', async () => {
		const { run, coder, folder, turns } = setup();
		await run('One');
		expect((await run('Two')).projectId).toBe('project');
		expect(coder.deleteSession).not.toHaveBeenCalled();
		expect((await run('Three', { folder: folder('b') })).workingDirectory).toBe(folder('b'));
		expect((await run('Four', { folder: folder('b'), name: 'codex' })).settings).toMatchObject({ runtime: 'codex' });
		expect(coder.deleteSession.mock.calls).toEqual([['project', 'chat-1'], ['project', 'chat-1']]);
		expect(turns).toHaveLength(4);
	});

	it('goes on in the workspace its chat was moved to, as what that chat started does', async () => {
		const { run, sessions, coder, folder, open } = setup();
		await run('One');
		await sessions.start('chat-1', { folder: folder('b'), task: 'Two', workspaceId: 'w' });
		await sessions.start('chat-2', { folder: folder('c'), task: 'Three', workspaceId: 'w' });
		sessions.moveChat('chat-1', 'elsewhere');
		for (const of of [sessions, open()])
			expect(Object.fromEntries(of.activity().sessions.map(({ task, workspaceId }) => [task, workspaceId]))).toEqual({ One: 'elsewhere', Two: 'elsewhere', Three: 'w' });
		expect((await run('Four', { workspaceId: 'elsewhere' })).projectId).toBe('project');
		expect(coder.deleteSession).not.toHaveBeenCalled();
	});

	it('works beside another session in its folder and holds the folder from none', async () => {
		const { ask, sessions, folder, turns, status } = setup();
		await sessions.start('chat', { folder: folder('a'), task: 'one', workspaceId: 'w' });
		const done = ask('two');
		await settle();
		expect(status()).toEqual({ one: 'running', two: 'running' });
		turns[0].end();
		await settle();
		await expect(sessions.start('chat', { folder: folder('a'), task: 'three', workspaceId: 'w' })).resolves.toMatchObject({ status: 'running' });
		turns[2].end();
		await settle();
		expect(sessions.holder('w', [path.join(folder('a'), 'x.ts')])).toBeUndefined();
		turns[1].end();
		await done;
	});

	it('asks in the chat when its user is there, and takes a broken answer for a no', async () => {
		const { ask, sessions, turns, coder } = setup();
		const answers = [async () => ({ approved: true }), async () => Promise.reject(new Error('gone'))];
		const done = ask('Fix it', {}, chat({ ask: () => answers.shift()?.(), tools: { url: 'u', token: 't', list: [] } }));
		await settle();
		expect(turns[0].held).toEqual({ attach: false, tools: { url: 'u', token: 't', list: [] } });
		turns[0].tell(permission('q1', {}));
		turns[0].tell(permission('q2', {}));
		await settle();
		expect(coder.respond.mock.calls.map(([, id, response]) => [id, response])).toEqual([['q1', { approved: true }], ['q2', { approved: false }]]);
		expect(sessions.activity().approvals).toEqual([]);
		turns[0].tell(permission('q3', { path: 'a.ts' }));
		expect(sessions.activity().approvals.map(({ requestId, summary }) => [requestId, summary])).toEqual([['q3', 'a.ts']]);
		turns[0].end();
		await done;
	});

	it('stops with its chat and wakes none', async () => {
		const { ask, turns, coder, settled } = setup();
		const stop = new AbortController();
		const done = ask('Fix it', {}, chat(), stop.signal);
		await settle();
		stop.abort();
		await expect(done).resolves.toMatchObject({ status: 'cancelled' });
		expect(coder.cancel).toHaveBeenCalledWith(turns[0].runId, -1);
		await later(5000);
		expect(settled).not.toHaveBeenCalled();
	});

	it('follows the turn the daemon went on with, under its run and with no new task', async () => {
		const { ask, turns, open, folder, status } = setup();
		void ask('Fix it', { system: 'You are Ada.' });
		await settle();
		const again = open();
		const tap = chat();
		const done = again.turn({ id: 'chat-1', name: 'claude', workspaceId: 'w', folder: folder('a'), task: 'Fix it', attach: true }, tap, never);
		await settle();
		expect(turns[1]).toMatchObject({ runId: turns[0].runId, held: { attach: true }, request: { input: '', sessionId: 'chat-1' } });
		turns[1].tell({ type: 'text-delta', delta: 'Fixed.' });
		turns[1].end('Fixed.');
		await expect(done).resolves.toMatchObject({ status: 'idle', text: 'Fixed.', task: 'Fix it' });
		expect(tap.text).toHaveBeenCalledWith('Fixed.');
		expect(status(again)).toEqual({ 'Fix it': 'idle' });
	});

	it('takes a correction from Activity while it runs and is not started from there', async () => {
		const { ask, sessions, turns, coder } = setup();
		const done = ask('Fix it');
		await settle();
		await expect(sessions.message('chat-1', 'Use tabs')).resolves.toBe(true);
		coder.steer.mockResolvedValueOnce(false);
		await expect(sessions.message('chat-1', 'Use tabs')).rejects.toThrow('This session cannot take a message now.');
		turns[0].end();
		await done;
		await expect(sessions.message('chat-1', 'Use tabs')).rejects.toThrow('This session cannot take a message now.');
		await expect(sessions.resume('chat-1')).resolves.toBe(false);
		expect(turns).toHaveLength(1);
	});
});
