import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { utilityProcess } from 'electron';
import { SdkHarness } from '../../../../src/main/coding/harness/sdk';
import type { HarnessContext, HarnessOptions } from '../../../../src/main/coding/harness/types';
import type { FromChild, FromHost, HostRun, ToHost } from '../../../../src/main/coding/host/protocol';

jest.mock('electron', () => ({ ...jest.requireActual('electron'), utilityProcess: { fork: jest.fn() } }));
const killTree = jest.fn(async (_pid: number) => undefined);
jest.mock('../../../../src/main/coding/harness/tree', () => ({ killTree: (pid: number) => killTree(pid) }));

const before = process.env.KUCEDR_E2E_DATA_ROOT;
let root: string;

class Child extends EventEmitter {
	readonly pid = 4242;
	readonly posted: ToHost[] = [];
	readonly kill = jest.fn();
	postMessage(message: ToHost): void {
		this.posted.push(message);
		this.emit('posted');
	}
	say(message: FromHost): void {
		this.emit('message', message);
	}
	work<T extends ToHost['type']>(type: T): Extract<ToHost, { type: T }> {
		return this.posted.find((message) => message.type === type) as Extract<ToHost, { type: T }>;
	}
}
const forked = (): Child => {
	const child = new Child();
	jest.mocked(utilityProcess.fork).mockReturnValueOnce(child as never);
	return child;
};
const settle = async (): Promise<void> => {
	for (let tick = 0; tick < 5; tick += 1) await new Promise((resolve) => setImmediate(resolve));
};
const until = async (done: () => boolean): Promise<void> => {
	for (let tries = 0; !done() && tries < 400; tries += 1) await new Promise((resolve) => setTimeout(resolve, 5));
	expect(done()).toBe(true);
};
const harness = (more: Partial<HarnessOptions> = {}): SdkHarness =>
	new SdkHarness({
		directory: path.join(root, 'coder', 'claude'),
		name: 'Claude',
		provider: { id: 'claude', name: 'Claude', authentication: 'oauth2' },
		sdk: { entry: 'claude' },
		environment: async () => ({ PATH: '/usr/bin' }),
		getApiKey: () => 'sk-agent',
		...more,
	});
const context = (more: Partial<HarnessContext> = {}): HarnessContext => ({
	projectId: 'p',
	cwd: root,
	settings: { runtime: 'claude', providerId: 'claude', modelId: 'opus', thinkingLevel: 'high', toolMode: 'coding' },
	skills: [],
	signal: new AbortController().signal,
	emit: jest.fn(),
	approve: jest.fn(async () => ({ approved: true })),
	saveSession: jest.fn(async () => undefined),
	onSteer: jest.fn(),
	...more,
});

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'sdk-harness-'));
	process.env.KUCEDR_E2E_DATA_ROOT = root;
});
afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	rmSync(root, { recursive: true, force: true });
});

it('gives the key of the agent to its process in a message and to no environment', async () => {
	mkdirSync(path.join(root, 'coder', 'codex'), { recursive: true });
	const child = forked();
	const done = harness().run('Fix it', context({ nativeSessionId: 'own-1', system: 'You are Ada.', excluded: ['/private'] }));
	await until(() => child.posted.length > 1);
	const [, args, options] = jest.mocked(utilityProcess.fork).mock.calls[0];
	expect(args).toEqual([]);
	expect(options).toMatchObject({ cwd: root, env: { PATH: '/usr/bin', DO_NOT_TRACK: '1' } });
	expect(JSON.stringify(options)).not.toContain('sk-agent');
	const run = child.work('run');
	expect(run).toMatchObject({ entry: 'claude', input: 'Fix it', apiKey: 'sk-agent', sessionId: 'own-1', modelId: 'opus', thinking: 'high', system: 'You are Ada.', excluded: ['/private'], env: {}, readOnly: false, fullAccess: false });
	expect(run.hidden).toEqual(expect.arrayContaining([path.join(root, 'providers'), path.join(root, 'coder', 'credentials.json'), path.join(root, 'coder', 'codex')]));
	expect(run.hidden).not.toContain(path.join(root, 'coder', 'claude'));
	child.say({ type: 'done', output: 'Fixed.' });
	await expect(done).resolves.toBe('Fixed.');
	expect(killTree).toHaveBeenCalledWith(4242);
	expect(child.kill).toHaveBeenCalledTimes(1);
});

it('sends the saved provider key with a model of that provider and never the agent key beside it', async () => {
	const child = forked();
	const model = { provider: 'openai', id: 'gpt', apiKey: 'sk-provider' };
	const done = harness({ sdk: { entry: 'pi', setup: 'model', model: () => model, catalog: () => ({ providers: [] }) } }).run('x', context());
	await until(() => child.posted.length > 1);
	expect(child.work('run').model).toEqual(model);
	expect(child.work('run')).not.toHaveProperty('apiKey');
	child.say({ type: 'done', output: '' });
	await done;
	await expect(harness({ sdk: { entry: 'pi', setup: 'key' }, getApiKey: () => undefined }).run('x', context())).rejects.toThrow('Claude');
	expect(utilityProcess.fork).toHaveBeenCalledTimes(1);
});

it.each([
	['read-only', true, false],
	['coding', false, false],
	['auto', false, true],
] as const)('tells the agent what %s lets it do', async (toolMode, readOnly, fullAccess) => {
	const child = forked();
	const base = context();
	const done = harness().run('x', { ...base, settings: { ...base.settings, toolMode } });
	await until(() => child.posted.length > 1);
	expect(child.work('run')).toMatchObject({ readOnly, fullAccess });
	child.say({ type: 'done', output: '' });
	await done;
});

it('passes on what the agent tells, and takes a failed approval for a no', async () => {
	const child = forked();
	const error = jest.spyOn(console, 'error').mockImplementation();
	const approve = jest.fn().mockResolvedValueOnce({ approved: true }).mockRejectedValueOnce(new Error('window closed'));
	const turn = context({ approve });
	const done = harness().run('x', turn);
	await until(() => child.posted.length > 1);
	child.say({ type: 'event', event: { type: 'text-delta', delta: 'Hi' } });
	child.say({ type: 'session', id: 'own-2' });
	child.say({ type: 'approve', requestId: 'q1', request: { toolName: 'Bash', input: {} } });
	child.say({ type: 'approve', requestId: 'q2', request: { toolName: 'Edit', input: {} } });
	await settle();
	expect(turn.emit).toHaveBeenCalledWith({ type: 'text-delta', delta: 'Hi' });
	expect(turn.saveSession).toHaveBeenCalledWith('own-2');
	expect(child.posted.slice(2)).toEqual([
		{ type: 'approval', requestId: 'q1', response: { approved: true } },
		{ type: 'approval', requestId: 'q2', response: { approved: false } },
	]);
	expect(error).toHaveBeenCalledTimes(1);
	error.mockRestore();
	child.say({ type: 'error', message: 'No credit.' });
	await expect(done).rejects.toThrow('No credit.');
	expect(killTree).toHaveBeenCalledTimes(1);
});

it('says so when the process of the agent goes without a word', async () => {
	const child = forked();
	const done = harness().run('x', context());
	await until(() => child.posted.length > 1);
	child.emit('exit', 134);
	await expect(done).rejects.toThrow('134');
});

it('asks the agent to stop and ends its process when it does not within three seconds', async () => {
	const child = forked();
	const stop = new AbortController();
	const done = harness().run('x', context({ signal: stop.signal }));
	await until(() => child.posted.length > 1);
	jest.useFakeTimers();
	try {
		const failed = expect(done).rejects.toThrow('Claude');
		stop.abort();
		expect(child.posted.at(-1)).toEqual({ type: 'abort' });
		jest.advanceTimersByTime(2999);
		await Promise.resolve();
		expect(killTree).not.toHaveBeenCalled();
		jest.advanceTimersByTime(1);
		await failed;
	} finally {
		jest.useRealTimers();
	}
	expect(killTree).toHaveBeenCalledWith(4242);
	await expect(harness().run('x', context({ signal: stop.signal }))).rejects.toBeDefined();
	expect(utilityProcess.fork).toHaveBeenCalledTimes(1);
});

it('gives back the corrections the agent did not take before its turn ended', async () => {
	const child = forked();
	let steer!: (text: string) => Promise<boolean>;
	const done = harness().run('x', context({ onSteer: (take) => (steer = take) }));
	await until(() => child.posted.length > 1);
	const [one, two, three] = [steer('One'), steer('Two'), steer('Three')];
	const sent = child.posted.filter((message) => message.type === 'steer');
	expect(sent.map(({ text }) => text)).toEqual(['One', 'Two', 'Three']);
	child.say({ type: 'steered', id: sent[1].id, taken: false });
	child.say({ type: 'steered', id: sent[0].id, taken: true });
	child.say({ type: 'done', output: '' });
	await done;
	await expect(Promise.all([one, two, three])).resolves.toEqual([true, false, false]);
});

describe('signing in', () => {
	it('puts the questions of the agent to the user and gives a cancelled one a no', async () => {
		const child = forked();
		const heard = jest.fn();
		const ask = jest.fn().mockResolvedValueOnce('sk-typed').mockRejectedValueOnce(new Error('closed'));
		const done = harness().connect(new AbortController().signal, heard, ask);
		await until(() => child.posted.length > 1);
		expect(child.work('call')).toMatchObject({ method: 'login', home: path.join(root, 'coder', 'claude') });
		child.say({ type: 'auth', event: { type: 'open', url: 'https://claude.ai' } as never });
		child.say({ type: 'approve', requestId: 'q1', request: { kind: 'input', toolName: 'key', input: {}, questions: [{ id: 'key', question: 'API key?', secret: true, provider: 'anthropic' }] } as never });
		child.say({ type: 'approve', requestId: 'q2', request: { toolName: 'plan', input: {} } });
		await settle();
		expect(heard).toHaveBeenCalledWith({ type: 'open', url: 'https://claude.ai' });
		expect(ask.mock.calls).toEqual([[{ type: 'prompt', message: 'API key?', secret: true, provider: 'anthropic' }], [{ type: 'prompt', message: 'plan' }]]);
		expect(child.posted.slice(2)).toEqual([
			{ type: 'approval', requestId: 'q1', response: { approved: true, answers: { key: 'sk-typed' } } },
			{ type: 'approval', requestId: 'q2', response: { approved: false } },
		]);
		child.say({ type: 'done', output: { configured: true } });
		await expect(done).resolves.toEqual({ configured: true });
	});

	it.each([
		[{ account: 'oauth', models: [] }, undefined, { configured: true, authType: 'oauth' }],
		[{ models: [] }, 'sk-agent', { configured: true, authType: 'api_key' }],
		[{ models: [] }, undefined, { configured: false }],
		[{ managed: true, models: [] }, undefined, { configured: true, managed: true }],
	])('is needed or not, as the agent says %j with the key %s', async (output, key, provider) => {
		const child = forked();
		const done = harness({ getApiKey: () => key }).listModels();
		await until(() => child.posted.length > 1);
		child.say({ type: 'done', output });
		expect((await done).providers).toEqual([expect.objectContaining(provider)]);
	});
});

describe('a turn that outlives the app', () => {
	const daemon = (up: boolean) => {
		const listeners: ((message: FromChild) => void)[] = [];
		const posted: ToHost[] = [];
		const end = jest.fn();
		return {
			listeners,
			posted,
			end,
			connect: jest.fn(async () => (up ? [] : Promise.reject(new Error('down')))),
			turn: jest.fn((..._args: unknown[]) => ({ listen: (heard: (message: FromChild) => void) => void listeners.push(heard), post: (message: ToHost) => void posted.push(message), end })),
		};
	};

	it('runs in the agents daemon, with no key in what starts it', async () => {
		const agents = daemon(true);
		const done = harness({ daemon: agents as never }).run('x', context({ held: { id: 'r1', attach: false } }));
		await until(() => agents.listeners.length === 1);
		expect(utilityProcess.fork).not.toHaveBeenCalled();
		expect(agents.turn).toHaveBeenCalledWith('r1', { script: expect.stringMatching(/coder\.js$/), cwd: root, env: expect.objectContaining({ PATH: '/usr/bin', DO_NOT_TRACK: '1' }) });
		expect(JSON.stringify(agents.turn.mock.calls)).not.toContain('sk-agent');
		expect((agents.posted.at(-1) as HostRun).apiKey).toBe('sk-agent');
		agents.listeners[0]({ type: 'done', output: 'Done.' });
		await expect(done).resolves.toBe('Done.');
		expect(agents.end).toHaveBeenCalledTimes(1);
	});

	it('is followed after a restart without being asked anything again', async () => {
		const agents = daemon(true);
		const done = harness({ daemon: agents as never }).run('', context({ held: { id: 'r1', attach: true } }));
		await until(() => agents.listeners.length === 1);
		expect(agents.turn.mock.calls).toEqual([['r1']]);
		expect(agents.posted).toEqual([]);
		agents.listeners[0]({ type: 'exit', code: null });
		await expect(done).rejects.toThrow('Claude');
	});

	it('runs in the app when the daemon does not start, as every turn does that need not outlive it', async () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation();
		const down = daemon(false);
		const up = daemon(true);
		for (const [agents, held] of [[down, { id: 'r1', attach: false }], [up, undefined]] as const) {
			const child = forked();
			const done = harness({ daemon: agents as never }).run('x', context({ held }));
			await until(() => child.posted.length > 1);
			expect(agents.turn).not.toHaveBeenCalled();
			child.say({ type: 'done', output: '' });
			await done;
		}
		expect(warn).toHaveBeenCalledTimes(1);
		warn.mockRestore();
	});
});
