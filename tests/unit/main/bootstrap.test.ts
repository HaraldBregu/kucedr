jest.mock('../../../src/main/coding/version', () => ({ packageVersion: jest.fn() }));
jest.mock('../../../src/main/memory', () => ({ createMemory: jest.fn() }));
jest.mock('../../../src/main/agent/sandbox', () => ({ ExecSandbox: jest.fn() }));

import { cleanup, type MainServices } from '../../../src/main/bootstrap';
import { WindowContextManager } from '../../../src/main/window_context';
import { memories } from '../../../src/main/memory/all';

it('settles storage operations before cloud and auth teardown, and still knows the windows, whose pages save as they close', async () => {
	let finishStorage: (() => void) | undefined;
	const storageOperations = {
		settle: jest.fn(
			() =>
				new Promise<void>((resolve) => {
					finishStorage = resolve;
				})
		),
	};
	const cloudService = { destroy: jest.fn(async () => undefined) };
	const authService = { destroy: jest.fn() };
	const memory = { stop: jest.fn(async () => undefined) };
	memories.set('default', memory as never);
	const logger = { info: jest.fn(), destroy: jest.fn() };
	const windowContextManager = new WindowContextManager(logger as never, { emit: jest.fn() } as never);
	windowContextManager.create({ id: 7, on: jest.fn() } as never);
	const services = {
		logger,
		terminalManager: { shutdown: jest.fn() },
		agentService: { destroy: jest.fn() },
		botHarness: { leave: jest.fn(), cancelAll: jest.fn() },
		codingService: { destroy: jest.fn() },
		realtimeVoiceManager: { stopAll: jest.fn(async () => undefined) },
		windowContextManager,
		storageOperations,
		cloudService,
		authService,
	} as unknown as MainServices;

	const cleaning = cleanup(services);
	for (let attempt = 0; attempt < 6 && !storageOperations.settle.mock.calls.length; attempt += 1) {
		await Promise.resolve();
	}

	expect(memory.stop).toHaveBeenCalledTimes(1);
	expect(storageOperations.settle).toHaveBeenCalledTimes(1);
	expect(cloudService.destroy).not.toHaveBeenCalled();
	expect(authService.destroy).not.toHaveBeenCalled();
	finishStorage?.();
	await cleaning;

	expect(cloudService.destroy).toHaveBeenCalledTimes(1);
	expect(authService.destroy).toHaveBeenCalledTimes(1);
	expect(windowContextManager.has(7)).toBe(true);
});
