import { z } from 'zod';
import type { Tool } from '../../agent/types';
import { tool } from '../../agent/tools/tool';
import { record, type RecordInput } from '../../agent/tools/application/record';
import { mediaAccess } from '../../agent/permissions/media_access';

const SOURCES = {
	microphone: { name: 'Record microphone', text: 'Records the microphone (audio)' },
	camera: { name: 'Record camera', text: 'Records the camera (video with audio)' },
	screen: { name: 'Record screen', text: 'Records the screen (video only), which needs macOS Screen Recording permission,' },
} as const;

// One source per tool, so a bot may record the screen without the camera; Settings > Tools > Application still governs each.
// ponytail: no source picker for the screen, a bot names its target; add record_select_source when a bot needs a window picked.
export function recordTool(source: keyof typeof SOURCES): Tool {
	return tool({
		id: `record_${source}`,
		category: 'system',
		name: SOURCES[source].name,
		description: `${SOURCES[source].text} in the background, only when asked to; it needs an open app window. action start returns at once with a recording id and the destination path; the file is written when the recording finishes. Give duration to stop automatically, or stop later with action stop. action status reports progress; with wait true it waits for the end (up to 9 minutes) and returns the final result. The file exists only once status is "completed".${source === 'screen' ? ' start needs target.' : ''}`,
		inputSchema: z.object({
			action: z.enum(['start', 'status', 'stop']),
			...(source === 'screen'
				? {
						target: z
							.enum(['full_screen', 'workspace', 'application'])
							.optional()
							.describe('start: full_screen is the entire display, workspace the Kucedr workspace window, application the Kucedr application.'),
					}
				: {}),
			duration: z.number().min(1).max(600).optional().describe('start: recording duration in seconds (max 600). Omit to record until stopped.'),
			directory: z
				.string()
				.optional()
				.describe(
					'start: directory to save the recording in, relative to the agent workspace. Absolute paths are supported and ~ expands to the user home. Defaults to ~/.kucedr/library; only set it when asked for a specific location.'
				),
			filename: z
				.string()
				.optional()
				.describe('start: file name for the recording, including the .webm extension. Any directory part is ignored; use directory instead.'),
			id: z.string().trim().min(1).max(256).optional().describe('status, stop: the recording id.'),
			wait: z.boolean().optional().describe('status: wait for the recording to finish before returning. Defaults to false.'),
		}),
		policy: { kind: 'builtin', id: 'application' },
		access: ({ action, directory }) => (action === 'start' ? mediaAccess(directory) : {}),
		execute: (input, signal) => {
			const { target } = input as { target?: RecordInput['target'] };
			if (source === 'screen' && input.action === 'start' && !target) throw new Error('start needs target.');
			return record({ ...input, source, target }, signal);
		},
	});
}
