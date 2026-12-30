import { executionScope } from '../../../../../src/main/agent/execution/scope';
import { recordingOwners } from '../../../../../src/main/agent/recordings/store';
import { mainWindows } from '../../../../../src/main/mains';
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
	executionScope.run(scope, () => applicationTool().run(input, signal));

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

import { applicationTool } from '../../../../../src/main/agent/tools/application/application';

const id = '123e4567-e89b-12d3-a456-426614174000';
const sources = [
	['microphone', microphone, {}],
	['camera', camera, {}],
	['screen', screen, { sourceId: 'screen:1' }],
] as const;

beforeEach(() => {
	jest.clearAllMocks();
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([{ id: 'screen:1', name: 'Screen 1' }] as never);
	const window = { webContents: { id: 1 }, getMediaSourceId: () => 'window:3' };
	mainWindows.add(window as never);
	jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([window] as never);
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
	expect(applicationTool().id).toBe('application');
	expect(() => applicationTool().parseInput({ source: 'microphone' })).toThrow();
	expect(() => applicationTool().parseInput({ source: 'tape', action: 'record_start' })).toThrow();
});

it.each(sources)('allows and cancels an owned %s recording with the run', async (source, recorder, extra) => {
	const controller = new AbortController();
	await ownedRun(
		{ source, action: 'record_start', duration: 1, filename: 'capture.webm', ...extra },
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

	await expect(ownedRun({ source: 'screen', action: 'record_start' })).resolves.toEqual({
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
			action: 'record_select_source',
			sources: [{ id: 'screen:1', name: 'Display 1', type: 'screen' }],
		})
	).rejects.toThrow('agent runtime');
});

it.each([
	['full_screen', 'screen:1'],
	['workspace', 'window:3'],
	['application', 'window:3'],
] as const)('starts the requested %s target without selecting a source', async (target, sourceId) => {
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([
		{ id: 'screen:1', name: 'Display 1' },
		{ id: 'window:2', name: 'Kucedr' },
		{ id: 'window:3', name: 'Project workspace' },
	] as never);

	await expect(
		ownedRun({ source: 'screen', action: 'record_start', target, filename: 'capture.webm' })
	).resolves.toMatchObject({ id, status: 'recording' });
	expect(screen.start).toHaveBeenCalledWith({ url: path.join('/library', 'capture.webm'), sourceId });
});

it('reports when no screen source is available', async () => {
	jest.mocked(desktopCapturer.getSources).mockResolvedValue([] as never);

	await expect(ownedRun({ source: 'screen', action: 'record_start' })).rejects.toThrow(
		'No display or window is available to record.'
	);
	expect(screen.start).not.toHaveBeenCalled();
});

it.each(sources)(
	'starts an owned %s recording until explicitly stopped when duration is omitted',
	async (source, recorder, extra) => {
		await ownedRun({ source, action: 'record_start', filename: 'capture.webm', ...extra });

		expect(recorder.start).toHaveBeenCalledWith({ url: path.join('/library', 'capture.webm'), ...extra });
	}
);

it.each(sources)('stops an owned %s recording', async (source, recorder) => {
	recordingOwners.set(recorder as never, new Map([[id, scope]]));
	await expect(ownedRun({ source, action: 'record_stop', id })).resolves.toMatchObject({
		id,
		status: 'recording',
	});
	expect(recorder.stop).toHaveBeenCalledWith(id);
});

it.each(sources)(
	'prevents other sessions from inspecting or stopping owned %s recordings',
	async (source, recorder, extra) => {
		await ownedRun({ source, action: 'record_start', duration: 1, ...extra });
		const foreign = { ...scope, sessionId: 'other' };
		await expect(
			executionScope.run(foreign, () => applicationTool().run({ source, action: 'record_status', id }))
		).rejects.toThrow('not owned');
		await expect(
			executionScope.run(foreign, () => applicationTool().run({ source, action: 'record_stop', id }))
		).rejects.toThrow('not owned');
		expect(recorder.stop).not.toHaveBeenCalled();
		await expect(ownedRun({ source, action: 'record_status', id })).resolves.toMatchObject({ id });
	}
);

it('does not start recording without an execution owner', async () => {
	await expect(applicationTool().run({ source: 'camera', action: 'record_start', duration: 1 })).rejects.toThrow(
		'owning session'
	);
	expect(camera.start).not.toHaveBeenCalled();
});

it.each(sources)('honors requested destinations for %s recordings', async (source, recorder, extra) => {
	for (const [directory, target] of [
		['captures', path.resolve('/workspace', 'captures')],
		['/Chosen # 雨', path.resolve('/Chosen # 雨')],
		['~/Movies', path.join(os.homedir(), 'Movies')],
	]) {
		await expect(
			ownedRun({
				source,
				action: 'record_start',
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
