import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-fork-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));
const mockFork = jest.fn();
jest.mock('electron', () => ({
	...jest.requireActual('../../../mocks/electron'),
	utilityProcess: { fork: (...args: unknown[]) => mockFork(...args) },
}));

import { forkSync, stopSync } from '../../../../src/main/backup/fork';
import { saveStorageSettings } from '../../../../src/main/backup/store';
import { pluginScripts } from '../../../../src/main/plugins';
import { storageProviders } from '../../../../src/main/storage/providers';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import { vaultKey } from '../../../../src/main/vault/key';
import { readSealed } from '../../../../src/main/vault/read';
import { setVault } from '../../../../src/main/vault/state';

interface Request {
	operation: string;
	roots: { path: string; prefix: string; prune: boolean }[];
	protectedRoot: string;
	vaultKey?: string;
	provider: { secretAccessKey: string; passphrase?: string };
	maxFileMb: number;
	excludePatterns?: string[];
}
type Child = EventEmitter & { kill: jest.Mock; postMessage(request: Request): void; request?: Request };

const folder = path.join(data, 'papers');
const script = (): string => pluginScripts('STORAGE')[0].name;
const child = (work: (child: Child) => void): Child => {
	const created: Child = Object.assign(new EventEmitter(), {
		kill: jest.fn(),
		postMessage(request: Request) {
			created.request = request;
			queueMicrotask(() => work(created));
		},
	});
	mockFork.mockReturnValueOnce(created);
	return created;
};
const choose = (passphrase?: string, extra: object = {}): void => {
	const { id } = storageProviders.save({
		name: 'Archive',
		endpoint: 'https://storage.example.test',
		region: 'auto',
		bucket: 'archive',
		accessKeyId: 'access-key',
		secretAccessKey: 'secret-key',
		forcePathStyle: false,
		...(passphrase ? { passphrase } : {}),
	});
	saveStorageSettings({ serviceId: script(), providerId: id, paths: [folder], syncEnabled: false, syncCronExpression: '0 3 * * *', ...extra });
};

beforeEach(() => {
	mkdirSync(folder, { recursive: true });
	process.env.OPENAI_API_KEY = 'key-of-the-shell';
	setVault(true);
});
afterEach(() => {
	delete process.env.OPENAI_API_KEY;
	setVault(false);
});
afterAll(() => rmSync(data, { recursive: true, force: true }));

it('hands the script the folders with their own places, the sign-in and what to leave out', async () => {
	choose(undefined, { maxFileMb: 5, excludePatterns: ['\\.tmp$'] });
	const started = child((running) => running.emit('message', { result: { uploaded: ['a.txt'] } }));

	await expect(forkSync('backup')).resolves.toEqual({ uploaded: ['a.txt'] });

	expect(started.request).toMatchObject({
		operation: 'backup',
		provider: { secretAccessKey: 'secret-key' },
		roots: [{ path: realpathSync(folder), prefix: expect.stringMatching(/^papers~[0-9a-f]{8}\/$/), prune: true }],
		protectedRoot: data,
		maxFileMb: 5,
		excludePatterns: ['\\.tmp$'],
	});
	const [entry, args, options] = mockFork.mock.calls[0];
	expect(readFileSync(entry, 'utf8')).not.toBe('');
	expect(args).toEqual([]);
	expect(options.env).not.toHaveProperty('OPENAI_API_KEY');
	expect(started.kill).toHaveBeenCalled();
});

it('keeps the place of a folder from one backup to the next', async () => {
	choose();
	const first = child((running) => running.emit('message', { result: 1 }));
	await forkSync('backup');
	const second = child((running) => running.emit('message', { result: 1 }));
	await forkSync('restore');

	expect(second.request?.roots).toEqual(first.request?.roots);
});

it('hands out the key of the encryption only for a backup that is encrypted itself', async () => {
	const ask = async (operation: 'backup' | 'restore'): Promise<string | undefined> => {
		const started = child((running) => running.emit('message', { result: 1 }));
		await forkSync(operation);
		return started.request?.vaultKey;
	};
	choose();
	expect(await ask('backup')).toBeUndefined();

	choose('a long passphrase');
	expect(await ask('backup')).toBe(vaultKey().toString('base64'));
	expect(await ask('restore')).toBeUndefined();
});

it('encrypts what a restore brought back, also when the restore broke off', async () => {
	choose();
	const chat = path.join(data, 'sessions', '11111111-1111-4111-8111-111111111111', 'messages.json');
	for (const end of ['message', 'exit'] as const) {
		child((running) => {
			mkdirSync(path.dirname(chat), { recursive: true });
			writeFileSync(chat, '[{"role":"user","content":"restored"}]');
			running.emit(end, end === 'message' ? { result: 1 } : 1);
		});

		await forkSync('restore').catch(() => undefined);

		expect(readFileSync(chat, 'utf8')).not.toContain('restored');
		expect(readSealed(chat)).toContain('restored');
	}
});

it('fails when the script says so and when it stops without an answer', async () => {
	choose();
	child((running) => running.emit('message', { error: 'Wrong passphrase' }));
	await expect(forkSync('backup')).rejects.toThrow('Wrong passphrase');

	child((running) => running.emit('exit', 9));
	await expect(forkSync('backup')).rejects.toThrow('9');
});

it('stops the script that runs and no other', async () => {
	choose();
	const running = child(() => undefined);
	const done = forkSync('backup');
	stopSync();
	expect(running.kill).toHaveBeenCalledTimes(1);
	running.emit('exit', 0);
	await expect(done).rejects.toThrow();

	stopSync();
	expect(running.kill).toHaveBeenCalledTimes(1);
});

it('takes the folders of the workspaces along when the user asked for that, and brings back missing ones', async () => {
	const project = path.join(data, 'project');
	mkdirSync(project, { recursive: true });
	writeWorkspaces([
		{ id: '11111111-1111-4111-8111-111111111111', name: 'Project', folder: project },
		{ id: '22222222-2222-4222-8222-222222222222', name: 'Gone', folder: path.join(data, 'gone') },
	]);
	const ask = async (operation: 'backup' | 'restore'): Promise<string[] | undefined> => {
		const started = child((running) => running.emit('message', { result: 1 }));
		await forkSync(operation);
		return started.request?.roots.map((root) => path.basename(root.path));
	};

	choose();
	expect(await ask('backup')).toEqual(['papers']);
	choose(undefined, { includeWorkspaces: true });
	expect(await ask('backup')).toEqual(['papers', 'project']);
	expect(await ask('restore')).toEqual(['papers', 'project', 'gone']);
	writeWorkspaces([]);
});

it('starts nothing without a folder', async () => {
	choose(undefined, { paths: [] });

	await expect(forkSync('backup')).rejects.toThrow(/upload|back up/i);
	await expect(forkSync('restore')).rejects.toThrow();
	expect(mockFork).not.toHaveBeenCalled();
});
