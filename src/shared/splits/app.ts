import type { BotSplit } from '../bot_splits';

export const APP_SPLITS: readonly BotSplit[] = [
	{
		id: 'settings',
		of: 'application',
		fixed: { action: 'settings' },
		fields: [],
		required: [],
		label: 'Read settings',
		editor: 'Reads the current app settings without changing them.',
		description:
			'Returns the current application settings, read-only: theme, language, font, chat text size, zoom, tray, keep awake, notifications, sound feedback, computer use, agent messaging and update channel.',
	},
	{
		id: 'show_map',
		of: 'application',
		fixed: { action: 'map' },
		fields: ['latitude', 'longitude', 'zoom', 'marker'],
		required: ['latitude', 'longitude'],
		label: 'Show map',
		editor: 'Opens a place on OpenStreetMap in the browser pane.',
		description:
			'Opens OpenStreetMap in the browser pane beside the chat, centred on latitude and longitude at zoom, with a marker on that point when marker is true. Use it when the user asks to see a place on a map, with coordinates from a reliable source, never guessed.',
	},
	{
		id: 'script_list',
		of: 'application',
		fixed: { action: 'script_list' },
		fields: [],
		required: [],
		label: 'List scripts',
		editor: 'Lists the plugin scripts that draw charts and views.',
		description:
			'Returns the available plugin scripts with their names, titles and descriptions. Scripts render a visual result (charts, drawings, views) straight into the user\'s view; call script_load before running one.',
	},
	{
		id: 'script_load',
		of: 'application',
		fixed: { action: 'script_load' },
		fields: ['name'],
		required: ['name'],
		label: 'Load script',
		editor: 'Reads the instructions of a plugin script.',
		description:
			'Returns the instructions of script name (every input field, allowed values and examples). It must come before script_run.',
	},
	{
		id: 'script_run',
		of: 'application',
		fixed: { action: 'script_run' },
		fields: ['name', 'input'],
		required: ['name'],
		label: 'Run script',
		editor: 'Runs a plugin script and shows its result to the user.',
		description:
			'Runs script name with the input its instructions (from script_load) describe, built from real data in the conversation, never invented. Its visual result is shown to the user automatically, so do not repeat it as text; on an error fix the input from the message and retry once.',
	},
	{
		id: 'record_microphone_start',
		of: 'application',
		fixed: { action: 'record_start', source: 'microphone' },
		fields: ['duration', 'directory', 'filename'],
		required: [],
		label: 'Start microphone recording',
		editor: 'Starts recording the microphone in the background.',
		description:
			'Only on an explicit user request: starts recording the microphone (audio) in the background; it needs an open app window. Returns at once with a recording id and the destination path; the file is written when the recording finishes. Give duration to stop automatically, or stop later with record_microphone_stop.',
	},
	{
		id: 'record_microphone_status',
		of: 'application',
		fixed: { action: 'record_status', source: 'microphone' },
		fields: ['id', 'wait'],
		required: ['id'],
		label: 'Microphone recording status',
		editor: 'Checks the progress of a microphone recording.',
		description:
			'Reports the progress of microphone recording id. With wait=true it waits for the end (up to 9 minutes) and returns the final result. The file exists only once status is "completed".',
	},
	{
		id: 'record_microphone_stop',
		of: 'application',
		fixed: { action: 'record_stop', source: 'microphone' },
		fields: ['id'],
		required: ['id'],
		label: 'Stop microphone recording',
		editor: 'Stops a microphone recording.',
		description:
			'Stops microphone recording id and returns its path and status.',
	},
	{
		id: 'record_camera_start',
		of: 'application',
		fixed: { action: 'record_start', source: 'camera' },
		fields: ['duration', 'directory', 'filename'],
		required: [],
		label: 'Start camera recording',
		editor: 'Starts recording the camera in the background.',
		description:
			'Only on an explicit user request: starts recording the camera (video with audio) in the background; it needs an open app window. Returns at once with a recording id and the destination path; the file is written when the recording finishes. Give duration to stop automatically, or stop later with record_camera_stop.',
	},
	{
		id: 'record_camera_status',
		of: 'application',
		fixed: { action: 'record_status', source: 'camera' },
		fields: ['id', 'wait'],
		required: ['id'],
		label: 'Camera recording status',
		editor: 'Checks the progress of a camera recording.',
		description:
			'Reports the progress of camera recording id. With wait=true it waits for the end (up to 9 minutes) and returns the final result. The file exists only once status is "completed".',
	},
	{
		id: 'record_camera_stop',
		of: 'application',
		fixed: { action: 'record_stop', source: 'camera' },
		fields: ['id'],
		required: ['id'],
		label: 'Stop camera recording',
		editor: 'Stops a camera recording.',
		description:
			'Stops camera recording id and returns its path and status.',
	},
	{
		id: 'record_screen_start',
		of: 'application',
		fixed: { action: 'record_start', source: 'screen' },
		fields: ['target', 'sourceId', 'duration', 'directory', 'filename'],
		required: [],
		label: 'Start screen recording',
		editor: 'Starts recording the screen in the background.',
		description:
			'Only on an explicit user request: starts recording the screen (video, plus microphone sound when the app may use the microphone) in the background; it needs an open app window and macOS Screen Recording permission. When the user directly requests the full screen, workspace or application, set target to start at once; otherwise start without target or sourceId, and if the result says selection_required, call record_screen_select_source with the returned sources unchanged, then start again with the returned sourceId. Returns a recording id and the destination path; give duration to stop automatically, or stop later with record_screen_stop.',
	},
	{
		id: 'record_screen_status',
		of: 'application',
		fixed: { action: 'record_status', source: 'screen' },
		fields: ['id', 'wait'],
		required: ['id'],
		label: 'Screen recording status',
		editor: 'Checks the progress of a screen recording.',
		description:
			'Reports the progress of screen recording id. With wait=true it waits for the end (up to 9 minutes) and returns the final result. The file exists only once status is "completed".',
	},
	{
		id: 'record_screen_stop',
		of: 'application',
		fixed: { action: 'record_stop', source: 'screen' },
		fields: ['id'],
		required: ['id'],
		label: 'Stop screen recording',
		editor: 'Stops a screen recording.',
		description:
			'Stops screen recording id and returns its path and status.',
	},
	{
		id: 'record_screen_select_source',
		of: 'application',
		fixed: { action: 'record_select_source', source: 'screen' },
		fields: ['sources'],
		required: ['sources'],
		label: 'Pick screen source',
		editor: 'Asks the user which screen or window to record.',
		description:
			'Asks the user to pick a screen or window to record from the sources returned by record_screen_start (selection_required), passed unchanged. Returns the chosen sourceId to start the recording again with.',
	},
	{
		id: 'create_image',
		of: 'media',
		fixed: { kind: 'image' },
		fields: ['prompt', 'count', 'directory', 'image'],
		required: ['prompt'],
		label: 'Create image',
		editor: 'Generates one to three images from a text prompt.',
		description:
			'Generates one to three images from a text prompt with the configured image model. Files are saved in ~/.kucedr/library by default and their absolute paths returned; images are shown to the user automatically, and to reference a file in markdown use its returned path. Set model options (image) only when the user asks for them.',
	},
	{
		id: 'create_video',
		of: 'media',
		fixed: { kind: 'video' },
		fields: ['prompt', 'directory', 'video'],
		required: ['prompt'],
		label: 'Create video',
		editor: 'Generates a video from a text prompt.',
		description:
			'Generates one video from a text prompt with the configured video model; it can take several minutes. The file is saved in ~/.kucedr/library by default and its absolute path returned. Set model options (video) only when the user asks for them.',
	},
	{
		id: 'create_sound',
		of: 'media',
		fixed: { kind: 'sound' },
		fields: ['prompt', 'directory', 'sound'],
		required: ['prompt'],
		label: 'Create sound',
		editor: 'Generates music or a sound effect from a text prompt.',
		description:
			'Generates music or a sound effect from a text prompt with the configured sound model. The file is saved in ~/.kucedr/library by default and its absolute path returned. Set model options (sound) only when the user asks for them.',
	},
];
