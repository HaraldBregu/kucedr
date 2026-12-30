import { EventEmitter } from 'node:events';
import type { AgentModule, FromHost, HostIO, HostRun, ToHost } from '../../../../src/main/coding/host/protocol';

const mockAgent: { -readonly [K in keyof AgentModule]: AgentModule[K] } = { run: async () => '' };
jest.mock('../../../../src/main/coding/agents/claude', () => ({ __esModule: true, default: mockAgent }));
const stopProcesses = jest.fn();
jest.mock('../../../../src/main/coding/harness/stop', () => ({ stopProcesses: (pids: number[]) => stopProcesses(pids) }));
jest.mock('../../../../src/main/coding/harness/levels', () => ({ processLevels: async () => [[10], [20, 21]] }));

const run = { type: 'run', entry: 'claude', env: {} } as unknown as HostRun;
let port: EventEmitter;
let said: FromHost[];

const settle = async (): Promise<void> => {
	for (let tick = 0; tick < 5; tick += 1) await new Promise((resolve) => setImmediate(resolve));
};
const tell = (message: ToHost): void => void port.emit('message', { data: message });
const during = (work: (io: HostIO) => Promise<string>): void => {
	mockAgent.run = (_run, io) => work(io);
	tell(run);
};

beforeEach(async () => {
	said = [];
	port = Object.assign(new EventEmitter(), { postMessage: (message: FromHost) => said.push(message) });
	Object.defineProperty(process, 'parentPort', { value: port, configurable: true });
	await jest.isolateModulesAsync(async () => {
		await import('../../../../src/main/coding/host/worker');
	});
});
afterEach(() => {
	Reflect.deleteProperty(process, 'parentPort');
	for (const method of ['catalog', 'check', 'commands', 'login', 'logout', 'deleteSession'] as const) delete mockAgent[method];
});

it('tells what the agent does and what it ends with', async () => {
	during(async (io) => {
		io.saveSession('own-1');
		io.emit({ type: 'text-delta', delta: 'Hi' });
		return 'Hi';
	});
	await settle();
	expect(said).toEqual([
		{ type: 'session', id: 'own-1' },
		{ type: 'event', event: { type: 'text-delta', delta: 'Hi' } },
		{ type: 'done', output: 'Hi' },
	]);
	during(async () => Promise.reject(new Error('No credit.')));
	await settle();
	expect(said.at(-1)).toEqual({ type: 'error', message: 'No credit.' });
});

it('keeps a correction that came early for the agent, and gives it back when the turn has ended', async () => {
	let end!: () => void;
	const taken: string[] = [];
	tell({ type: 'steer', id: 's1', text: 'One' });
	during(async (io) => {
		io.onSteer((text) => {
			taken.push(text);
			return text !== 'Two';
		});
		await new Promise<void>((resolve) => (end = resolve));
		return '';
	});
	await settle();
	tell({ type: 'steer', id: 's2', text: 'Two' });
	end();
	await settle();
	tell({ type: 'steer', id: 's3', text: 'Three' });
	expect(taken).toEqual(['One', 'Two']);
	expect(said).toEqual([
		{ type: 'steered', id: 's1', taken: true },
		{ type: 'steered', id: 's2', taken: false },
		{ type: 'done', output: '' },
		{ type: 'steered', id: 's3', taken: false },
	]);
});

it('gives a correction back that no agent took', async () => {
	tell({ type: 'steer', id: 's1', text: 'One' });
	during(async () => '');
	await settle();
	expect(said).toEqual([{ type: 'steered', id: 's1', taken: false }, { type: 'done', output: '' }]);
});

it('waits for the answer to what the agent asks, and refuses all of it on a stop', async () => {
	const answers: unknown[] = [];
	during(async (io) => {
		answers.push(await io.approve('Bash', { command: 'ls' }));
		answers.push(await Promise.all([io.approve('Edit', {}), io.ask({ toolName: 'ask', input: {} })]));
		answers.push(await io.approve('Late', {}));
		return '';
	});
	await settle();
	const asked = (): Extract<FromHost, { type: 'approve' }>[] => said.filter((message) => message.type === 'approve');
	expect(asked()).toEqual([{ type: 'approve', requestId: expect.any(String), request: { toolName: 'Bash', input: { command: 'ls' } } }]);
	tell({ type: 'approval', requestId: 'another', response: { approved: false } });
	tell({ type: 'approval', requestId: asked()[0].requestId, response: { approved: true } });
	await settle();
	expect(asked()).toHaveLength(3);
	tell({ type: 'abort' });
	await settle();
	expect(answers).toEqual([true, [false, { approved: false }], false]);
	expect(asked()).toHaveLength(3);
	expect(stopProcesses).toHaveBeenCalledWith([20, 21]);
	expect(stopProcesses.mock.invocationCallOrder).toHaveLength(1);
});

it('asks the agent for what is no turn, and does without what it has not', async () => {
	const call = async (method: string, more: object = {}): Promise<FromHost> => {
		tell({ type: 'call', entry: 'claude', home: '/home', apiKey: 'sk', method, ...more } as never);
		await settle();
		return said.at(-1)!;
	};
	expect(await call('commands')).toEqual({ type: 'done', output: [] });
	expect((await call('login')).type).toBe('error');
	mockAgent.check = jest.fn(async () => Promise.reject(new Error('Not installed.')));
	expect(await call('catalog')).toEqual({ type: 'error', message: 'Not installed.' });
	mockAgent.catalog = jest.fn(async () => ({ models: [] }));
	expect(await call('catalog', { terminal: true })).toEqual({ type: 'done', output: { models: [] } });
	expect(mockAgent.catalog).toHaveBeenCalledWith('/home', 'sk', true);
	mockAgent.logout = jest.fn(async () => undefined);
	await call('logout', { account: 'openai' });
	expect(mockAgent.logout).toHaveBeenCalledWith('/home', 'openai');
	mockAgent.deleteSession = jest.fn(async () => undefined);
	await call('deleteSession');
	expect(mockAgent.deleteSession).not.toHaveBeenCalled();
	await call('deleteSession', { sessionId: 'own-1' });
	expect(mockAgent.deleteSession).toHaveBeenCalledWith('/home', 'own-1');
});

it('gives no program it starts the mark of the daemon it runs in, and ends with that daemon', async () => {
	Reflect.deleteProperty(process, 'parentPort');
	const heard: Record<string, (message?: unknown) => void> = {};
	const on = jest.spyOn(process, 'on').mockImplementation(((name: string, listener: () => void) => {
		heard[name] = listener;
		return process;
	}) as never);
	const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
	const send = process.send;
	process.send = ((message: FromHost) => said.push(message) > 0) as never;
	process.env.ELECTRON_RUN_AS_NODE = '1';
	jest.useFakeTimers({ doNotFake: ['setImmediate'] });
	try {
		await jest.isolateModulesAsync(async () => {
			await import('../../../../src/main/coding/host/worker');
		});
		let mark: string | undefined = 'none';
		mockAgent.run = async () => {
			mark = process.env.ELECTRON_RUN_AS_NODE;
			return 'Hi';
		};
		heard.message(run);
		await settle();
		expect(mark).toBeUndefined();
		expect(said).toEqual([{ type: 'done', output: 'Hi' }]);
		heard.disconnect();
		await settle();
		expect(stopProcesses).toHaveBeenCalledWith([10, 20, 21]);
		expect(exit).not.toHaveBeenCalled();
		jest.advanceTimersByTime(2000);
		expect(exit).toHaveBeenCalledWith(1);
	} finally {
		jest.useRealTimers();
		process.send = send;
		delete process.env.ELECTRON_RUN_AS_NODE;
		on.mockRestore();
		exit.mockRestore();
	}
});
