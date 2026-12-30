import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-vector-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockFork = jest.fn();
jest.mock('electron', () => ({ ...jest.requireActual('../../../mocks/electron'), utilityProcess: { fork: (...args: unknown[]) => mockFork(...args) } }));
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import { safeStorage } from 'electron';
import { saveVectorScriptKey, vectorKeysPath } from '../../../../src/main/database/vector_keys';
import { vectorScriptAdapter } from '../../../../src/main/database/vector_script';

class Child extends EventEmitter {
	postMessage = jest.fn();
	kill = jest.fn();
}
let child: Child;
const script = { name: 'shelf', title: 'Shelf', directory: path.join(root, 'shelf'), plugin: { id: 'shelf', name: 'Shelves' }, metadata: { entry: 'dist/index.js' } } as never;
const adapter = vectorScriptAdapter(script);
const upload = (more = {}) =>
	adapter.upload({
		apiKey: 'key',
		indexName: 'work',
		generation: 'one',
		dimensions: 2,
		records: [{ id: '1', path: 'a.md', text: 'A', vector: [1, 2], secret: 'not for the script' }],
		assertCurrent: () => undefined,
		...more,
	} as never);

beforeEach(() => {
	child = new Child();
	mockFork.mockReturnValue(child);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('hands a script only the records and its key, and never the environment of the app', async () => {
	process.env.OPENAI_API_KEY = 'sk-from-the-shell';
	try {
		const sent = upload();
		child.emit('message', {});
		await sent;
	} finally {
		delete process.env.OPENAI_API_KEY;
	}

	expect(mockFork.mock.calls[0][0]).toBe(path.join(root, 'shelf', 'dist', 'index.js'));
	expect(JSON.stringify(mockFork.mock.calls[0][2].env)).not.toContain('sk-from-the-shell');
	expect(child.postMessage).toHaveBeenCalledWith({
		operation: 'upload',
		provider: { apiKey: 'key' },
		indexName: 'work',
		generation: 'one',
		dimensions: 2,
		records: [{ id: '1', path: 'a.md', text: 'A', vector: [1, 2] }],
	});
	expect(child.kill).toHaveBeenCalledTimes(1);
});

it('fails when the script says so, ends early or is stopped', async () => {
	const refused = upload();
	child.emit('message', { error: 'Index is full.' });
	await expect(refused).rejects.toThrow('Index is full.');

	const ended = upload();
	child.emit('exit', 1);
	await expect(ended).rejects.toThrow('Shelf');

	child.kill.mockClear();
	const controller = new AbortController();
	const stopped = upload({ signal: controller.signal });
	controller.abort(new Error('Stopped.'));
	await expect(stopped).rejects.toThrow('Stopped.');
	expect(child.kill).toHaveBeenCalledTimes(1);

	mockFork.mockClear();
	await expect(upload({ signal: controller.signal })).rejects.toThrow('Stopped.');
	expect(mockFork).not.toHaveBeenCalled();
});

it('uploads nothing when the user chose another database in between', async () => {
	const assertCurrent = jest.fn(() => {
		throw new Error('Changed.');
	});
	await expect(upload({ assertCurrent })).rejects.toThrow('Changed.');
	expect(mockFork).not.toHaveBeenCalled();
});

it('keeps the key of a script encrypted, and keeps none where it cannot', () => {
	expect(adapter.apiKey()).toBeUndefined();
	saveVectorScriptKey('shelf', 'shelf-key');
	expect(adapter.apiKey()).toBe('shelf-key');
	expect(readFileSync(vectorKeysPath, 'utf8')).not.toContain('shelf-key');

	jest.mocked(safeStorage.isEncryptionAvailable).mockReturnValue(false);
	try {
		expect(() => saveVectorScriptKey('shelf', 'other-key')).toThrow();
		expect(() => adapter.apiKey()).toThrow();
	} finally {
		jest.mocked(safeStorage.isEncryptionAvailable).mockReturnValue(true);
	}
});
