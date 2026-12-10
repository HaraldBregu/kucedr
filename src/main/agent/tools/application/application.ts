import { z } from 'zod';
import { mediaAccess } from '../../permissions/media_access';
import { tool } from '../tool';
import { record, type RecordInput } from './record';
import { script } from './script';
import { settings } from './settings';

export const applicationTool = tool({
	id: 'application',
	category: 'system',
	name: 'Application',
	description:
		'Application functions. action settings returns the current application settings; they are read-only here. Scripts from the Scripts section: action script_load returns the instructions of the script name (every input field, allowed values and examples), call it before script_run; action script_run runs the script name with the input documented in its instructions, and its visual result is shown to the user automatically. Recording, only when the user explicitly asks: record audio from the user microphone, video (with audio) from the user camera, or the user screen (video only), in the background. It requires an open app window, and macOS Screen Recording permission for the screen. action record_start returns at once with a recording id and the destination path; the file is written when the recording finishes. Give duration to stop automatically, or stop later with action record_stop. action record_status reports progress; with wait=true it blocks until the recording finishes (up to 9 minutes) and returns the final result. The recorded file exists only once status is "completed". For the screen: when the user directly requests the full screen, workspace or application, set target to start immediately. Otherwise start without target or sourceId; if the result says selection_required, call action record_select_source with the returned sources unchanged so the user picks one, then start again with the returned sourceId.',
	inputSchema: z.object({
		action: z.enum([
			'settings',
			'script_load',
			'script_run',
			'record_start',
			'record_status',
			'record_stop',
			'record_select_source',
		]),
		name: z.string().optional().describe('script_load, script_run: the script name from the Scripts section.'),
		input: z
			.record(z.string(), z.unknown())
			.optional()
			.describe('script_run: the input object documented in the instructions returned by script_load.'),
		source: z.enum(['microphone', 'camera', 'screen']).optional().describe('record_*: what to record.'),
		target: z
			.enum(['full_screen', 'workspace', 'application'])
			.optional()
			.describe(
				'record_start, screen only: the capture target explicitly requested by the user. full_screen is the entire display, workspace the Kucedr workspace, application the Kucedr application. Starts recording without asking the user to select a source.'
			),
		sourceId: z
			.string()
			.trim()
			.min(1)
			.max(256)
			.optional()
			.describe('record_start, screen only: the source id returned by record_select_source.'),
		duration: z
			.number()
			.min(1)
			.max(600)
			.optional()
			.describe('record_start: recording duration in seconds (max 600). Omit to record until stopped.'),
		directory: z
			.string()
			.optional()
			.describe(
				'record_start: directory to save the recording in, relative to the agent workspace. Absolute paths are supported and ~ expands to the user home. Defaults to ~/.kucedr/library; only set it when the user asks for a specific location.'
			),
		filename: z
			.string()
			.optional()
			.describe(
				'record_start: file name for the recording, including the .webm extension (recordings are always WebM). Any directory part is ignored; use directory instead. Defaults to <source>-<timestamp>.webm.'
			),
		id: z.string().trim().min(1).max(256).optional().describe('record_status, record_stop: the recording id.'),
		wait: z
			.boolean()
			.optional()
			.describe('record_status: wait for the recording to finish before returning. Defaults to false.'),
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
			.describe('record_select_source: the capture sources returned by record_start, unchanged.'),
	}),
	access: ({ action, directory }) => (action === 'record_start' ? mediaAccess(directory) : {}),
	execute: async ({ action, name, input, sources: _sources, source, ...recording }, signal) => {
		if (action === 'settings') return settings();
		if (action === 'script_load' || action === 'script_run') {
			if (!name) throw new Error(`${action} needs name.`);
			return script(action, name, input);
		}
		if (!source) throw new Error(`${action} needs source.`);
		return record({ ...recording, source, action: action.slice('record_'.length) as RecordInput['action'] }, signal);
	},
});
