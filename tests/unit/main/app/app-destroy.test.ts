import { EventEmitter } from 'node:events';

const mockSleep = jest.fn<Promise<void>, [number]>();
jest.mock('node:timers/promises', () => ({ setTimeout: (ms: number) => mockSleep(ms) }));

import { destroyAllApps } from '../../../../src/main/apps/app_destroy_all';
import { openAppWindows } from '../../../../src/main/apps/app_render';

const windows = openAppWindows as Map<string, unknown>;
const never = new Promise<void>(() => undefined);

function open(id: string) {
	let gone = false;
	const window = { isDestroyed: () => gone, destroy: jest.fn(() => void (gone = true)) };
	const contents = Object.assign(new EventEmitter(), { isDestroyed: () => false, close: jest.fn() });
	windows.set(id, { window, contents });
	return { window, contents };
}

describe('app shutdown', () => {
	beforeEach(() => {
		windows.clear();
		mockSleep.mockImplementation(() => Promise.resolve());
	});
	afterEach(() => windows.clear());

	it('lets every page save before its window goes', async () => {
		mockSleep.mockImplementation((ms) => (ms === 1000 ? never : Promise.resolve()));
		const [notes, tasks] = [open('notes'), open('tasks')];
		const done = destroyAllApps();
		expect(notes.contents.close).toHaveBeenCalledWith({ waitForBeforeUnload: true });
		expect(tasks.contents.close).toHaveBeenCalledWith({ waitForBeforeUnload: true });
		tasks.contents.emit('destroyed');
		await new Promise((resolve) => setImmediate(resolve));
		expect([notes.window.destroy, tasks.window.destroy].map((destroy) => destroy.mock.calls.length)).toEqual([0, 1]);
		notes.contents.emit('destroyed');
		await done;
		expect(notes.window.destroy).toHaveBeenCalledTimes(1);
	});

	it('ends a page that does not end by itself, and leaves windows alone that are gone', async () => {
		const stuck = open('stuck');
		const gone = open('gone');
		gone.window.destroy();
		await destroyAllApps();
		expect(stuck.window.destroy).toHaveBeenCalledTimes(1);
		expect(mockSleep).toHaveBeenCalledWith(1000);
		expect(gone.contents.close).not.toHaveBeenCalled();
		expect(gone.window.destroy).toHaveBeenCalledTimes(1);
	});

	it('closes a window whose page never loaded', async () => {
		const { window } = open('blank');
		windows.set('blank', { window });
		await destroyAllApps();
		expect(window.destroy).toHaveBeenCalledTimes(1);
	});
});
