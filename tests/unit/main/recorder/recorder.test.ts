import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow } from 'electron';
import { createRecorder } from '../../../../src/main/recorder/recorder';

describe('recorder capture ownership', () => {
	let directory: string;

	beforeEach(async () => {
		jest.clearAllMocks();
		directory = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-recorder-'));
	});

	afterEach(async () => {
		await fs.rm(directory, { recursive: true, force: true });
	});

	it('uses one trusted capture host and accepts completion only from that host', async () => {
		const firstContents = {
			id: 11,
			getURL: () =>
				pathToFileURL(path.join(app.getAppPath(), 'out/renderer/index.html')).toString(),
			isDestroyed: () => false,
			once: jest.fn().mockReturnThis(),
			off: jest.fn().mockReturnThis(),
			send: jest.fn(),
		};
		const secondContents = { ...firstContents, id: 12, send: jest.fn() };
		jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([
			{ isDestroyed: () => false, webContents: firstContents },
			{ isDestroyed: () => false, webContents: secondContents },
		] as never);
		const recorder = createRecorder({ command: 'capture:command', event: 'capture:event' });
		const output = path.join(directory, 'capture.webm');

		const recording = recorder.start({ url: output, duration: 1_000 });
		expect(firstContents.send).toHaveBeenCalledWith(
			'capture:command',
			expect.objectContaining({ type: 'start', id: recording.id })
		);
		expect(secondContents.send).not.toHaveBeenCalledWith('capture:command', expect.anything());

		await expect(
			recorder.chunk({ id: recording.id, sequence: 0, data: new Uint8Array([1]) }, 12)
		).rejects.toThrow('different capture host');
		await expect(fs.readFile(output)).rejects.toMatchObject({ code: 'ENOENT' });

		await Promise.all([
			recorder.chunk(
				{ id: recording.id, sequence: 0, data: new Uint8Array(Buffer.from('recorded')) },
				11
			),
			recorder.chunk({ id: recording.id, sequence: 1, data: new Uint8Array([33]) }, 11),
		]);
		await recorder.complete({ id: recording.id, mimeType: 'video/webm' }, 11);
		await expect(fs.readFile(output, 'utf8')).resolves.toBe('recorded!');
	});

	it('keeps a recording active without a duration until explicitly stopped', async () => {
		const contents = {
			id: 11,
			getURL: () =>
				pathToFileURL(path.join(app.getAppPath(), 'out/renderer/index.html')).toString(),
			isDestroyed: () => false,
			once: jest.fn().mockReturnThis(),
			off: jest.fn().mockReturnThis(),
			send: jest.fn(),
		};
		jest
			.mocked(BrowserWindow.getAllWindows)
			.mockReturnValue([{ isDestroyed: () => false, webContents: contents }] as never);
		const recorder = createRecorder({ command: 'capture:command', event: 'capture:event' });
		const recording = recorder.start({ url: path.join(directory, 'capture.webm') });

		expect(recording.duration).toBeUndefined();
		expect(contents.send).toHaveBeenCalledWith('capture:command', {
			type: 'start',
			id: recording.id,
		});

		recorder.stop(recording.id);
		expect(contents.send).toHaveBeenLastCalledWith('capture:command', {
			type: 'stop',
			id: recording.id,
		});
		await recorder.complete({ id: recording.id, mimeType: 'video/webm' }, 11);
		expect(recorder.get(recording.id)).toMatchObject({ status: 'error' });
	});

	it('rejects duplicate sessions and refuses to overwrite an existing output', async () => {
		const contents = {
			id: 11,
			getURL: () =>
				pathToFileURL(path.join(app.getAppPath(), 'out/renderer/index.html')).toString(),
			isDestroyed: () => false,
			once: jest.fn().mockReturnThis(),
			off: jest.fn().mockReturnThis(),
			send: jest.fn(),
		};
		jest
			.mocked(BrowserWindow.getAllWindows)
			.mockReturnValue([{ isDestroyed: () => false, webContents: contents }] as never);
		const recorder = createRecorder({ command: 'capture:command', event: 'capture:event' });
		const output = path.join(directory, 'capture.webm');
		await fs.writeFile(output, 'keep');

		const first = recorder.start({ url: path.join(directory, 'first.webm'), duration: 1_000 });
		expect(() =>
			recorder.start({ url: path.join(directory, 'second.webm'), duration: 1_000 })
		).toThrow('already in progress');
		recorder.cancel(first.id);
		await expect(fs.readFile(output, 'utf8')).resolves.toBe('keep');
		await expect(
			recorder.chunk({ id: first.id, sequence: 0, data: new Uint8Array([1]) }, 11)
		).resolves.toBeUndefined();

		const second = recorder.start({ url: output, duration: 1_000 });
		await expect(
			recorder.chunk({ id: second.id, sequence: 0, data: new Uint8Array([1]) }, 11)
		).rejects.toThrow('already exists');
		expect(recorder.get(second.id)).toMatchObject({ status: 'error' });
		await expect(fs.readFile(output, 'utf8')).resolves.toBe('keep');
	});

	it('preserves chunk order and cleans the file on capture failure', async () => {
		const contents = {
			id: 11,
			getURL: () =>
				pathToFileURL(path.join(app.getAppPath(), 'out/renderer/index.html')).toString(),
			isDestroyed: () => false,
			once: jest.fn().mockReturnThis(),
			off: jest.fn().mockReturnThis(),
			send: jest.fn(),
		};
		jest
			.mocked(BrowserWindow.getAllWindows)
			.mockReturnValue([{ isDestroyed: () => false, webContents: contents }] as never);
		const recorder = createRecorder({ command: 'capture:command', event: 'capture:event' });
		const output = path.join(directory, 'failed.webm');
		const recording = recorder.start({ url: output, duration: 1_000 });
		const first = recorder.chunk({ id: recording.id, sequence: 0, data: new Uint8Array([1]) }, 11);
		const second = recorder.chunk({ id: recording.id, sequence: 1, data: new Uint8Array([2]) }, 11);
		await Promise.all([first, second]);
		await recorder.complete({ id: recording.id, error: 'Capture ended unexpectedly.' }, 11);
		await expect(fs.readFile(output)).rejects.toMatchObject({ code: 'ENOENT' });
		expect(recorder.get(recording.id)).toMatchObject({ status: 'error' });
	});
});

describe('recorder limits and endings', () => {
	const url = pathToFileURL(path.join(app.getAppPath(), 'out/renderer/index.html')).toString();
	let directory: string;
	let output: string;
	let contents: EventEmitter & { id: number; send: jest.Mock };
	let recorder: ReturnType<typeof createRecorder>;

	const begin = (config: object = {}): string => recorder.start({ url: output, ...config }).id;
	const send = (id: string, sequence: number, data: unknown = new Uint8Array([65 + sequence])): Promise<void> =>
		recorder.chunk({ id, sequence, data: data as Uint8Array }, 11);
	const kept = (): Promise<string | undefined> => fs.readFile(output, 'utf8').catch(() => undefined);

	beforeEach(async () => {
		directory = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-recorder-'));
		output = path.join(directory, 'capture.webm');
		contents = Object.assign(new EventEmitter(), { id: 11, getURL: () => url, isDestroyed: () => false, send: jest.fn() });
		jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([{ isDestroyed: () => false, webContents: contents }] as never);
		recorder = createRecorder({ command: 'capture:command', event: 'capture:event' });
	});

	afterEach(async () => {
		jest.useRealTimers();
		jest.restoreAllMocks();
		await recorder.destroy();
		await fs.rm(directory, { recursive: true, force: true });
	});

	it.each([
		['a relative path', { url: 'capture.webm' }],
		['another kind of file', { url: path.join(os.tmpdir(), 'capture.sh') }],
		['no length', { duration: 0 }],
		['an endless length', { duration: Infinity }],
		['an empty source', { sourceId: ' ' }],
	])('refuses to record with %s', (_name, config) => {
		expect(() => begin(config)).toThrow();
		expect(recorder.list()).toEqual([]);
		expect(contents.send).not.toHaveBeenCalled();
	});

	it('records in no window but one of the app', () => {
		contents = Object.assign(contents, { getURL: () => 'https://example.com/index.html' });
		expect(() => begin()).toThrow('No app window');
	});

	it('refuses data that is not a piece of a recording and goes on', async () => {
		const id = begin();
		for (const data of ['text', new Uint8Array(0), null]) await expect(send(id, 0, data)).rejects.toThrow('invalid');
		for (const sequence of [-1, 0.5]) await expect(send(id, sequence)).rejects.toThrow('invalid');
		await send(id, 0);
		expect(recorder.get(id)).toMatchObject({ status: 'recording' });
		await expect(recorder.complete({ id, mimeType: 'video/webm' }, 12)).rejects.toThrow();
		await recorder.complete({ id, mimeType: 'video/webm' }, 11);
		expect(recorder.get(id)).toMatchObject({ status: 'completed', size: 1 });
		await expect(send(id, 1)).resolves.toBeUndefined();
		expect(await kept()).toBe('A');
	});

	it.each([
		['is over 8 MB', 1, new Uint8Array(8 * 1024 * 1024 + 1), 'too large'],
		['skips one', 2, undefined, 'out of order'],
		['comes twice', 0, undefined, 'out of order'],
	])('gives up and leaves no file when a piece %s', async (_name, sequence, data, error) => {
		const id = begin();
		await send(id, 0);
		await send(id, sequence, data ?? new Uint8Array([1]));
		expect(recorder.get(id)).toMatchObject({ status: 'error', error: expect.stringContaining(error) });
		expect(await kept()).toBeUndefined();
	});

	it('gives up when the disk cannot keep up', async () => {
		const id = begin();
		const pieces = Array.from({ length: 9 }, (_, index) => send(id, index).catch(() => undefined));
		await expect(recorder.waitFor(id)).resolves.toMatchObject({ status: 'error', error: expect.stringContaining('keep up') });
		await Promise.all(pieces);
	});

	it('stops at 256 MB and keeps everything before it', async () => {
		const write = jest.fn(async (_data: Uint8Array, _offset: number, length: number) => ({ bytesWritten: length }));
		jest.spyOn(fs, 'open').mockResolvedValue({ write, close: async () => undefined } as never);
		const removed = jest.spyOn(fs, 'rm');
		const id = begin();
		const piece = new Uint8Array(8 * 1024 * 1024);
		for (let sequence = 0; sequence < 33; sequence += 1) await send(id, sequence, piece);
		expect(write).toHaveBeenCalledTimes(32);
		expect(contents.send).toHaveBeenLastCalledWith('capture:command', { type: 'stop', id });
		await send(id, 33, new Uint8Array([1]));
		await recorder.complete({ id, mimeType: 'video/webm' }, 11);
		expect(write).toHaveBeenCalledTimes(32);
		expect(recorder.get(id)).toMatchObject({ status: 'completed', size: 256 * 1024 * 1024, error: expect.stringContaining('256 MB') });
		expect(removed).not.toHaveBeenCalled();
	});

	it.each(['did-navigate', 'destroyed'])('saves what was recorded when its window is gone (%s)', async (event) => {
		const id = begin();
		await send(id, 0);
		contents.emit(event);
		await expect(recorder.waitFor(id)).resolves.toMatchObject({ status: 'completed' });
		expect(await kept()).toBe('A');
		expect(contents.eventNames()).toEqual([]);
		recorder.cancel(begin({ url: path.join(directory, 'next.webm') }));
	});

	it('saves what it has when a stopped recording never reports its end', async () => {
		jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
		const id = begin();
		await send(id, 0);
		recorder.stop(id);
		jest.advanceTimersByTime(14_999);
		expect(recorder.get(id)).toMatchObject({ status: 'stopping' });
		jest.advanceTimersByTime(1);
		await expect(recorder.waitFor(id)).resolves.toMatchObject({ status: 'completed' });
		expect(await kept()).toBe('A');
	});

	it('gives up on a recording that runs past its length', async () => {
		jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
		const id = begin({ duration: 1_000 });
		jest.advanceTimersByTime(15_999);
		expect(recorder.get(id)).toMatchObject({ status: 'selecting' });
		jest.advanceTimersByTime(1);
		await expect(recorder.waitFor(id)).resolves.toMatchObject({ status: 'error', error: 'Recording timed out.' });
		expect(contents.send).toHaveBeenCalledWith('capture:command', { type: 'cancel', id });
	});

	it('leaves no file of a cancelled recording', async () => {
		const id = begin();
		await send(id, 0);
		recorder.cancel(id);
		await expect(recorder.waitFor(id)).resolves.toMatchObject({ status: 'cancelled' });
		for (let turn = 0; turn < 200 && (await kept()) !== undefined; turn += 1) await new Promise((resolve) => setImmediate(resolve));
		expect(await kept()).toBeUndefined();
	});

	it('saves an open recording when the app quits', async () => {
		const id = begin();
		await send(id, 0);
		contents.send.mockImplementation((_channel, command: { type: string }) => {
			if (command.type === 'stop') void recorder.complete({ id, mimeType: 'video/webm' }, 11);
		});
		await recorder.destroy();
		expect(await kept()).toBe('A');
	});

	it('knows no recording it did not start', async () => {
		await expect(recorder.waitFor('other')).rejects.toThrow('Unknown recording');
		expect(recorder.get('other')).toBeUndefined();
	});
});
