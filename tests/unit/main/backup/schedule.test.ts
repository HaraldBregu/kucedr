import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-schedule-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import {
	nextStorageSync,
	rescheduleStorageSync,
	startStorageSync,
	stopStorageSync,
} from '../../../../src/main/backup/schedule';
import { saveStorageSettings } from '../../../../src/main/backup/store';
import { pluginScripts } from '../../../../src/main/plugins';
import { storageProviders } from '../../../../src/main/storage/providers';

const hour = 3_600_000;
const logger = { info: jest.fn(), error: jest.fn() };
const operations = {
	backup: jest.fn(() => ({ operationId: 'one', trigger: 'scheduled' })),
	wait: jest.fn(async () => ({ state: 'completed', transferred: 1 })),
};
const choose = (extra: object = {}): void => {
	const [saved] = storageProviders.list();
	const provider =
		saved ??
		storageProviders.save({
			name: 'Archive',
			endpoint: 'https://storage.example.test',
			region: 'auto',
			bucket: 'archive',
			accessKeyId: 'access-key',
			secretAccessKey: 'secret-key',
			forcePathStyle: false,
		});
	saveStorageSettings({
		serviceId: pluginScripts('STORAGE')[0].name,
		providerId: provider.id,
		paths: [path.join(data, 'papers')],
		syncEnabled: true,
		syncCronExpression: '0 * * * *',
		...extra,
	});
};

beforeEach(() => {
	jest.useFakeTimers({ now: new Date(2026, 0, 1, 9, 30) });
	operations.backup.mockReturnValue({ operationId: 'one', trigger: 'scheduled' });
	operations.wait.mockResolvedValue({ state: 'completed', transferred: 1 });
	choose();
});
afterEach(() => {
	stopStorageSync();
	jest.useRealTimers();
});
afterAll(() => rmSync(data, { recursive: true, force: true }));

it('backs up when the time comes and says when that is', async () => {
	startStorageSync(logger, operations as never);

	expect(nextStorageSync()).toBe(new Date(2026, 0, 1, 10).toISOString());
	await jest.advanceTimersByTimeAsync(hour / 2 - 1000);
	expect(operations.backup).not.toHaveBeenCalled();
	await jest.advanceTimersByTimeAsync(2000);
	expect(operations.backup).toHaveBeenCalledTimes(1);
	await jest.advanceTimersByTimeAsync(hour);
	expect(operations.backup).toHaveBeenCalledTimes(2);
	expect(logger.error).not.toHaveBeenCalled();
});

it('makes up for a backup the computer slept through, once and a minute after it woke', async () => {
	startStorageSync(logger, operations as never);

	jest.setSystemTime(new Date(2026, 0, 1, 14, 10));
	await jest.advanceTimersByTimeAsync(hour / 2 + 2000);
	const ran = operations.backup.mock.calls.length;
	await jest.advanceTimersByTimeAsync(60_000);

	expect(ran).toBe(0);
	expect(operations.backup).toHaveBeenCalledTimes(1);
});

it('follows a changed schedule and stops when it is turned off', async () => {
	startStorageSync(logger, operations as never);

	choose({ syncCronExpression: '0 12 * * *' });
	rescheduleStorageSync();
	await jest.advanceTimersByTimeAsync(2 * hour);
	expect(operations.backup).not.toHaveBeenCalled();
	await jest.advanceTimersByTimeAsync(hour);
	expect(operations.backup).toHaveBeenCalledTimes(1);

	choose({ syncEnabled: false });
	rescheduleStorageSync();
	expect(nextStorageSync()).toBeUndefined();
	await jest.advanceTimersByTimeAsync(48 * hour);
	expect(operations.backup).toHaveBeenCalledTimes(1);
});

it('does nothing after the app began to quit', async () => {
	startStorageSync(logger, operations as never);
	stopStorageSync();
	rescheduleStorageSync();

	await jest.advanceTimersByTimeAsync(5 * hour);

	expect(operations.backup).not.toHaveBeenCalled();
	expect(nextStorageSync()).toBeUndefined();
});

it('goes on with the next backup after one that failed', async () => {
	operations.backup.mockImplementationOnce(() => {
		throw new Error('offline');
	});
	startStorageSync(logger, operations as never);

	await jest.advanceTimersByTimeAsync(2 * hour);

	expect(logger.error).toHaveBeenCalledWith('Storage', 'Auto sync failed', expect.objectContaining({ message: 'offline' }));
	expect(operations.wait).toHaveBeenCalledTimes(1);
});
