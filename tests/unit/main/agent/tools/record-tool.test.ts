import { executionScope } from '../../../../../src/main/agent/execution/scope';
import { recordingOwners } from '../../../../../src/main/agent/recordings/store';
import { BrowserWindow, desktopCapturer } from 'electron';
import path from 'node:path';
import os from 'node:os';
const scope = {
	ownerId: 'interactive:session',
	source: 'interactive' as const,
	sessionId: 'session',
	runId: 'run',
};
const ownedRun = (input: Record<string, unknown>, signal?: AbortSignal) =>
	executionScope.run(scope, () => recordTool.run(input, signal));

const microphone = { start: jest.fn(), stop: jest.fn(), cancel: jest.fn(), get: jest.fn() };
const camera = { start: jest.fn(), stop: jest.fn(), cancel: jest.fn(), get: jest.fn() };
const screen = { start: jest.fn(), stop: jest.fn(), cancel: jest.fn(), get: jest.fn() };

jest.mock('../../../../../src/main/recorder', () => ({ microphone, camera, screen }));
jest.mock('../../../../../src/main/shared/agent_location', () => ({
	agentLocation: () => '/workspace',
}));
jest.mock('../../../../../src/main/workspaces/current', () => ({
	currentWorkspace: () => ({ id: 'default', files: '/workspace', library: '/library' }),
}));

import { recordTool } from '../../../../../src/main/agent/tools/system/record';

const id = '123e4567-e89b-12d3-a456-426614174000';
const sources = [
	['microphone', microphone, {}],
	['camera', camera, {}],
	['screen', screen, { sourceId: 'screen:1' }],
] as const;

beforeEach(() => {
	jest.clearAllMocks();
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([{ id: 'screen:1', name: 'Screen 1' }] as never);
	jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([{ webContents: { id: 1 } }] as never);
	for (const recorder of [microphone, camera, screen]) {
		recordingOwners.delete(recorder as never);
		recorder.start.mockImplementation(({ url }: { url: string }) => ({
			id,
			url,
			status: 'recording',
			duration: 1_000,
		}));
		recorder.get.mockReturnValue({
			id,
			url: '/workspace/capture.webm',
			status: 'recording',
			duration: 1_000,
		});
	}
});

it('is the single record tool', () => {
	expect(recordTool.id).toBe('record');
	expect(() => recordTool.parseInput({ source: 'microphone' })).toThrow();
	expect(() => recordTool.parseInput({ source: 'tape', action: 'start' })).toThrow();
});

it.each(sources)('allows and cancels an owned %s recording with the run', async (source, recorder, extra) => {
	const controller = new AbortController();
	await ownedRun(
		{ source, action: 'start', duration: 1, filename: 'capture.webm', ...extra },
		controller.signal
	);
	controller.abort();
	expect(recorder.cancel).toHaveBeenCalledWith(id);
});

it('lists screen sources before starting a screen recording', async () => {
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([
		{ id: 'screen:1', name: 'Display 1' },
		{ id: 'window:2', name: 'Kucedr' },
	] as never);

	await expect(ownedRun({ source: 'screen', action: 'start' })).resolves.toEqual({
		status: 'selection_required',
		sources: [
			{ id: 'screen:1', name: 'Display 1', type: 'screen' },
			{ id: 'window:2', name: 'Kucedr', type: 'window' },
		],
	});
	expect(screen.start).not.toHaveBeenCalled();
});

it('leaves source selection to the agent runtime', async () => {
	await expect(
		ownedRun({
			source: 'screen',
			action: 'select_source',
			sources: [{ id: 'screen:1', name: 'Display 1', type: 'screen' }],
		})
	).rejects.toThrow('agent runtime');
});

it.each([
	['full_screen', 'screen:1'],
	['workspace', 'window:3'],
	['application', 'window:2'],
] as const)('starts the requested %s target without selecting a source', async (target, sourceId) => {
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([
		{ id: 'screen:1', name: 'Display 1' },
		{ id: 'window:2', name: 'Kucedr' },
		{ id: 'window:3', name: 'Project workspace' },
	] as never);

	await expect(
		ownedRun({ source: 'screen', action: 'start', target, filename: 'capture.webm' })
	).resolves.toMatchObject({ id, status: 'recording' });
	expect(screen.start).toHaveBeenCalledWith({ url: '/library/capture.webm', sourceId });
});

it('reports when no screen source is available', async () => {
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([] as never);

	await expect(ownedRun({ source: 'screen', action: 'start' })).rejects.toThrow(
		'No display or window is available to record.'
	);
	expect(screen.start).not.toHaveBeenCalled();
});

it.each(sources)(
	'starts an owned %s recording until explicitly stopped when duration is omitted',
	async (source, recorder, extra) => {
		await ownedRun({ source, action: 'start', filename: 'capture.webm', ...extra });

		expect(recorder.start).toHaveBeenCalledWith({ url: '/library/capture.webm', ...extra });
	}
);

it.each(sources)('stops an owned %s recording', async (source, recorder) => {
	recordingOwners.set(recorder as never, new Map([[id, scope]]));
	await expect(ownedRun({ source, action: 'stop', id })).resolves.toMatchObject({
		id,
		status: 'recording',
	});
	expect(recorder.stop).toHaveBeenCalledWith(id);
});

it.each(sources)(
	'prevents other sessions from inspecting or stopping owned %s recordings',
	async (source, recorder, extra) => {
		await ownedRun({ source, action: 'start', duration: 1, ...extra });
		const foreign = { ...scope, sessionId: 'other' };
		await expect(
			executionScope.run(foreign, () => recordTool.run({ source, action: 'status', id }))
		).rejects.toThrow('not owned');
		await expect(
			executionScope.run(foreign, () => recordTool.run({ source, action: 'stop', id }))
		).rejects.toThrow('not owned');
		expect(recorder.stop).not.toHaveBeenCalled();
		await expect(ownedRun({ source, action: 'status', id })).resolves.toMatchObject({ id });
	}
);

it('does not start recording without an execution owner', async () => {
	await expect(recordTool.run({ source: 'camera', action: 'start', duration: 1 })).rejects.toThrow(
		'owning session'
	);
	expect(camera.start).not.toHaveBeenCalled();
});

it.each(sources)('honors requested destinations for %s recordings', async (source, recorder, extra) => {
	for (const [directory, target] of [
		['captures', '/workspace/captures'],
		['/Chosen # 雨', '/Chosen # 雨'],
		['~/Movies', path.join(os.homedir(), 'Movies')],
	]) {
		await expect(
			ownedRun({
				source,
				action: 'start',
				directory,
				filename: 'ignored/capture.webm',
				duration: 2,
				...extra,
			})
		).resolves.toMatchObject({ path: path.join(target, 'capture.webm') });
		expect(recorder.start).toHaveBeenLastCalledWith({
			url: path.join(target, 'capture.webm'),
			duration: 2000,
			...extra,
		});
	}
});
