import type { BotSplit } from '../bot_splits';

export const CORE_SPLITS: readonly BotSplit[] = [
	{
		id: 'process_list',
		of: 'process',
		fixed: { action: 'list' },
		fields: [],
		required: [],
		label: 'List processes',
		editor: 'Lists the command sessions this chat started with bash.',
		description:
			'List the command sessions that bash started in this session: live ones with pid, command, workdir, exit state and output lengths, plus finished earlier runs. Use it to find a sessionId before polling or reading a log instead of starting the same command again.',
	},
	{
		id: 'process_poll',
		of: 'process',
		fixed: { action: 'poll' },
		fields: ['sessionId', 'timeout'],
		required: ['sessionId'],
		label: 'Poll process',
		editor: 'Waits briefly for new output from a running command and returns its status.',
		description:
			'Wait up to timeout milliseconds (default 5000, max 540000) for new output or exit of a bash session, then return its status with the output since the last poll (stdout and stderr as one stream, at most its last 2000 lines or 50 KB). A quiet, successful finish shows as exited with exitCode 0. For a finished earlier run it returns the tail of its saved log.',
	},
	{
		id: 'process_log',
		of: 'process',
		fixed: { action: 'log' },
		fields: ['sessionId', 'offset', 'lines'],
		required: ['sessionId'],
		label: 'Read process log',
		editor: 'Reads a page of a command\'s output by line.',
		description:
			'Return a page of a bash session\'s output by line: offset is the 0-based first line (default 0), lines the page size (default 200). The result includes nextOffset and hasMore for pagination. Also works on finished earlier runs.',
	},
	{
		id: 'process_write',
		of: 'process',
		fixed: { action: 'write' },
		fields: ['sessionId', 'text'],
		required: ['sessionId', 'text'],
		label: 'Write to process',
		editor: 'Sends text to a running command\'s input.',
		description:
			'Write text to a running bash session\'s stdin as-is, with no newline added. Fails if the session has exited or has no stdin.',
	},
	{
		id: 'process_send_keys',
		of: 'process',
		fixed: { action: 'send-keys' },
		fields: ['sessionId', 'bytes', 'literal'],
		required: ['sessionId'],
		label: 'Send keys to process',
		editor: 'Sends a named key such as Ctrl+C or Enter to a running command.',
		description:
			'Send keys to a running bash session\'s stdin. bytes takes a named key (Enter, Return, Tab, Escape, Backspace, Ctrl+C, Ctrl+D, Ctrl+Z, Ctrl+L, Up, Down, Right, Left) or \\xNN escape sequences. literal is written verbatim. Pass one of them; bytes wins when both are given.',
	},
	{
		id: 'process_submit',
		of: 'process',
		fixed: { action: 'submit' },
		fields: ['sessionId'],
		required: ['sessionId'],
		label: 'Submit to process',
		editor: 'Presses Enter in a running command.',
		description:
			'Write a newline to a running bash session\'s stdin, as pressing Enter would. Fails if the session has exited.',
	},
	{
		id: 'process_paste',
		of: 'process',
		fixed: { action: 'paste' },
		fields: ['sessionId', 'text'],
		required: ['sessionId', 'text'],
		label: 'Paste into process',
		editor: 'Pastes text into a running command\'s input.',
		description:
			'Paste text into a running bash session\'s stdin as-is, with no newline added. Fails if the session has exited or has no stdin.',
	},
	{
		id: 'process_kill',
		of: 'process',
		fixed: { action: 'kill' },
		fields: ['sessionId', 'signal'],
		required: ['sessionId'],
		label: 'Kill process',
		editor: 'Stops a running command and everything it started.',
		description:
			'Terminate a bash session\'s process tree with signal, a signal name such as SIGINT or SIGKILL (default SIGTERM). The session stays listed so its output can still be read.',
	},
	{
		id: 'process_clear',
		of: 'process',
		fixed: { action: 'clear' },
		fields: ['sessionId'],
		required: ['sessionId'],
		label: 'Clear process output',
		editor: 'Empties a command\'s buffered output.',
		description:
			'Clear the buffered output of a bash session so later polls show only new output. The process itself keeps running.',
	},
	{
		id: 'process_remove',
		of: 'process',
		fixed: { action: 'remove' },
		fields: ['sessionId'],
		required: ['sessionId'],
		label: 'Remove process',
		editor: 'Stops a command if it is still running and forgets it.',
		description:
			'Remove a bash session from the list, terminating its process tree first if it is still running.',
	},
	{
		id: 'edit_replace',
		of: 'edit',
		fixed: { action: 'replace' },
		fields: ['path', 'oldText', 'newText'],
		required: ['path', 'oldText', 'newText'],
		label: 'Edit file',
		editor: 'Replaces one exact piece of text in a file.',
		description:
			'Change one UTF-8 text file by replacing one exact match of oldText with newText. oldText must appear exactly once, so include enough surrounding text. CRLF line endings are kept.',
	},
	{
		id: 'edit_undo',
		of: 'edit',
		fixed: { action: 'undo' },
		fields: [],
		required: [],
		label: 'Undo file change',
		editor: 'Reverts the last file change made in this chat.',
		description:
			'Revert the most recent write, edit or patch of this session and return the restored paths. Refuses when a file changed since.',
	},
	{
		id: 'edit_redo',
		of: 'edit',
		fixed: { action: 'redo' },
		fields: [],
		required: [],
		label: 'Redo file change',
		editor: 'Reapplies the last undone file change.',
		description:
			'Reapply the most recently undone write, edit or patch of this session and return the restored paths. Refuses when a file changed since.',
	},
	{
		id: 'memory_remember',
		of: 'memory',
		fixed: { action: 'remember' },
		fields: ['fact'],
		required: ['fact'],
		label: 'Remember fact',
		editor: 'Saves a fact about the user when they ask for it.',
		description:
			'Save a durable fact about the user, right away and only when the user explicitly asks. Write fact as one short, self-contained sentence, then tell the user exactly what was saved.',
	},
	{
		id: 'memory_forget',
		of: 'memory',
		fixed: { action: 'forget' },
		fields: ['match'],
		required: ['match'],
		label: 'Forget facts',
		editor: 'Deletes saved facts that contain the given text.',
		description:
			'Delete every saved fact containing match as whole words, only when the user explicitly asks. Pass a distinctive part of the fact, not a single common word or a part of a word, then tell the user exactly which facts were deleted or that nothing matched.',
	},
	{
		id: 'skill_load',
		of: 'skill',
		fixed: { action: 'load' },
		fields: ['name'],
		required: ['name'],
		label: 'Load skill',
		editor: 'Activates a skill whose description matches the task.',
		description:
			'Activate one agent skill by exact name when the request matches its description or the user asks for it. Its instructions and resource root arrive on the next model turn.',
	},
	{
		id: 'skill_list',
		of: 'skill',
		fixed: { action: 'list' },
		fields: [],
		required: [],
		label: 'List skills',
		editor: 'Lists the available skills and their descriptions.',
		description:
			'Return the available skills with their names and descriptions. Use it when the name of a skill suggests it may cover the task and its description is needed to decide, or when asked to list or inspect skills.',
	},
	{
		id: 'skill_unload',
		of: 'skill',
		fixed: { action: 'unload' },
		fields: ['name'],
		required: ['name'],
		label: 'Unload skill',
		editor: 'Ends a loaded skill once its task is done.',
		description:
			'End a loaded skill by exact name once the task it was loaded for is finished: call it with the last step of that task, never while the skill still waits for an answer. Its instructions stay for the rest of this reply and are gone from the next message.',
	},
];
