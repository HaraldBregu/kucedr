import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { camera, microphone, screen } from '../../../recorder';
import { mediaDirectory } from '../../../shared/media_directory';
import { recordingOwner } from '../../recordings/owner';
import { rememberRecording } from '../../recordings/remember';
import { mediaAccess } from '../../permissions/media_access';
import { tool } from '../tool';
import { captureSource } from './capture';

const recorders = { camera, microphone, screen };

const MAX_WAIT_MS = 9 * 60_000;

export const recordTool = tool({
	id: 'record',
	category: 'system',
	name: 'Record',
	description:
		'Record audio from the user microphone, video (with audio) from the user camera, or the user screen (video only), in the background. Requires an open app window, and macOS Screen Recording permission for the screen. action start returns at once with a recording id and the destination path; the file is written when the recording finishes. Give duration to stop automatically, or stop later with action stop. action status reports progress; with wait=true it blocks until the recording finishes (up to 9 minutes) and returns the final result. The recorded file exists only once status is "completed". For the screen: when the user directly requests the full screen, workspace or application, set target to start immediately. Otherwise start without target or sourceId; if the result says selection_required, call action select_source with the returned sources unchanged so the user picks one, then start again with the returned sourceId.',
	inputSchema: z.object({
		source: z.enum(['microphone', 'camera', 'screen']).describe('What to record.'),
		action: z.enum(['start', 'status', 'stop', 'select_source']),
		target: z
			.enum(['full_screen', 'workspace', 'application'])
			.optional()
			.describe(
				'Screen start only: the capture target explicitly requested by the user. full_screen is the entire display, workspace the Kucedr workspace, application the Kucedr application. Starts recording without asking the user to select a source.'
			),
		sourceId: z
			.string()
			.trim()
			.min(1)
			.max(256)
			.optional()
			.describe('Screen start only: the source id returned by select_source.'),
		duration: z
			.number()
			.min(1)
			.max(600)
			.optional()
			.describe('start: recording duration in seconds (max 600). Omit to record until stopped.'),
		directory: z
			.string()
			.optional()
			.describe(
				'start: directory to save the recording in, relative to the agent workspace. Absolute paths are supported and ~ expands to the user home. Defaults to ~/.kucedr/library; only set it when the user asks for a specific location.'
			),
		filename: z
			.string()
			.optional()
			.describe(
				'start: file name for the recording, including the .webm extension (recordings are always WebM). Any directory part is ignored; use directory instead. Defaults to <source>-<timestamp>.webm.'
			),
		id: z.string().min(1).optional().describe('status and stop: the recording id returned by start.'),
		wait: z
			.boolean()
			.optional()
			.describe('status: wait for the recording to finish before returning. Defaults to false.'),
		sources: z
			.array(
				z.object({
					id: z.string().trim().min(1).max(256),
					name: z.string().trim().min(1).max(256),
					type: z.enum(['screen', 'window']),
				})
			)
			.min(1)
			.max(64)
			.optional()
			.describe('select_source: the capture sources returned by start, unchanged.'),
	}),
	access: ({ action, directory }) => (action === 'start' ? mediaAccess(directory) : {}),
	execute: async ({ source, action, target, sourceId, duration, directory, filename, id, wait }, signal) => {
		signal?.throwIfAborted();
		const recorder = recorders[source];
		if (action === 'select_source')
			throw new Error('Screen source selection must be executed by the agent runtime.');
		if (action === 'start') {
			const capture = source === 'screen' ? await captureSource(target, sourceId) : undefined;
			if (typeof capture === 'object') return capture;
			const owner = recordingOwner(recorder);
			const url = path.join(mediaDirectory(directory), path.basename(filename ?? `${source}-${Date.now()}.webm`));
			if (fs.existsSync(url)) throw new Error(`Recording file already exists: ${url}`);
			const recording = recorder.start({
				url,
				...(capture === undefined ? {} : { sourceId: capture }),
				...(duration === undefined ? {} : { duration: duration * 1000 }),
			});
			rememberRecording(recorder, recording.id, owner);
			signal?.addEventListener('abort', () => recorder.cancel(recording.id), { once: true });
			return { id: recording.id, path: recording.url, status: recording.status, durationMs: recording.duration };
		}
		if (!id) throw new Error(`${action} needs the recording id.`);
		recordingOwner(recorder, id);
		if (action === 'stop') {
			const recording = recorder.get(id);
			if (!recording) throw new Error(`Unknown ${source} recording: ${id}`);
			recorder.stop(id);
			return { id, path: recording.url, status: recorder.get(id)?.status };
		}
		const settled = new AbortController();
		const recording = wait
			? await Promise.race([
					recorder.waitFor(id),
					delay(MAX_WAIT_MS, undefined, {
						signal: signal ? AbortSignal.any([signal, settled.signal]) : settled.signal,
					}).then(() => recorder.get(id)),
				]).finally(() => settled.abort())
			: recorder.get(id);
		if (!recording) throw new Error(`Unknown ${source} recording: ${id}`);
		return {
			id: recording.id,
			path: recording.url,
			status: recording.status,
			durationMs: recording.duration,
			mimeType: recording.mimeType,
			size: recording.size,
			error: recording.error,
		};
	},
});
