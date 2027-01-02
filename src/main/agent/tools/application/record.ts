import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { camera, microphone, screen } from '../../../recorder';
import { mediaDirectory } from '../../../shared/media_directory';
import { recordingOwner } from '../../recordings/owner';
import { rememberRecording } from '../../recordings/remember';
import { askForRecording } from '../system/consent';
import { captureSource } from '../system/capture';

const recorders = { camera, microphone, screen };

const MAX_WAIT_MS = 9 * 60_000;

export interface RecordInput {
	action: 'start' | 'status' | 'stop' | 'select_source';
	source: 'microphone' | 'camera' | 'screen';
	target?: 'full_screen' | 'workspace' | 'application';
	sourceId?: string;
	duration?: number;
	directory?: string;
	filename?: string;
	id?: string;
	wait?: boolean;
}

export async function record({ source, action, target, sourceId, duration, directory, filename, id, wait }: RecordInput, signal?: AbortSignal) {
	signal?.throwIfAborted();
	const recorder = recorders[source];
	if (action === 'select_source')
		throw new Error('Screen source selection must be executed by the agent runtime.');
	if (action === 'start') {
		const capture = source === 'screen' ? await captureSource(target, sourceId) : undefined;
		signal?.throwIfAborted();
		if (typeof capture === 'object') return capture;
		await askForRecording(source);
		signal?.throwIfAborted();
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
	if (!id) throw new Error(`record_${action} needs the recording id.`);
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
}
