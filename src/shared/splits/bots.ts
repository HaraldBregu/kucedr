import type { BotSplit } from '../bot_splits';

export const BOTS_SPLITS: readonly BotSplit[] = [
	{
		id: 'bot_list',
		of: 'bot',
		fixed: { action: 'list' },
		fields: ['query'],
		required: [],
		label: 'List bots',
		editor: 'Lists the other bots with what they do, their background tasks and jobs.',
		description:
			'List the user\'s other bots with their detail (specialization), the start of what they do, their coding agent if any, their background tasks with what starts them, their jobs by session and what they are working on. Bots marked network belong to other people and come from the online registry; pass query to search them by name or description.',
	},
	{
		id: 'bot_show',
		of: 'bot',
		fixed: { action: 'show' },
		fields: ['name'],
		required: ['name'],
		label: 'Show bot',
		editor: 'Shows one bot whole: description, avatar, model or coding agent, tools and tasks.',
		description:
			'Show one bot whole: its detail, full description, avatar, model or coding agent, skills, tools, MCP tools, folder and background tasks, plus its jobs. name is the bot name from bot_list, or the id of a network bot.',
	},
	{
		id: 'bot_harnesses',
		of: 'bot',
		fixed: { action: 'harnesses' },
		fields: [],
		required: [],
		label: 'List coding agents',
		editor: 'Lists the signed-in coding agents a bot can run on, with their models.',
		description:
			'List the signed-in coding agents (such as Claude or Codex) a bot can run on in place of a model, each with its id and models. Use these ids and model ids in a bot\'s harness.',
	},
	{
		id: 'bot_send',
		of: 'bot',
		fixed: { action: 'send' },
		fields: ['name', 'text', 'session'],
		required: ['name', 'text'],
		label: 'Send task to bot',
		editor: 'Hands a bot a task, or answers a waiting bot, and returns at once.',
		description:
			'Start a bot on a task and return at once with the job\'s session; the bot sees nothing of this chat, so text must carry everything it needs. You are told in this chat when it finishes, fails or has a question, so do not poll; a waiting bot gets your answer through send, with the job\'s session when it has more than one question open, and passing an ended job\'s session continues that conversation. name is the bot name from bot_list, or a network bot\'s id, whose task leaves this device and asks the user first.',
	},
	{
		id: 'bot_answer',
		of: 'bot',
		fixed: { action: 'answer' },
		fields: ['name', 'session', 'allow', 'answers'],
		required: ['name'],
		label: 'Answer bot\'s coding agent',
		editor: 'Answers a permission or question from a bot\'s coding agent so it can go on.',
		description:
			'Let a bot that runs on a coding agent go on after its agent asked for a permission or had a question: allow true or false for a permission, answers for its questions in their order, with the job\'s session. One of allow or answers is required. A permission is always the user\'s to give: answer only after they replied.',
	},
	{
		id: 'bot_status',
		of: 'bot',
		fixed: { action: 'status' },
		fields: ['name'],
		required: [],
		label: 'Bot job status',
		editor: 'Shows where a bot\'s jobs are, or every working bot\'s jobs.',
		description:
			'Show where each job is: for the bot called name (or a network bot id), its jobs and what it is working on, including asks its coding agent waits on; left out, every bot that has jobs or is working. You are told when a job ends, so do not poll.',
	},
	{
		id: 'bot_stop',
		of: 'bot',
		fixed: { action: 'stop' },
		fields: ['name', 'session'],
		required: ['name'],
		label: 'Stop bot',
		editor: 'Cancels a bot\'s open jobs, or only one of them.',
		description:
			'Cancel the open jobs of the bot called name (or a network bot id), or only the one whose session is passed.',
	},
	{
		id: 'setup_show',
		of: 'setup',
		fixed: { action: 'show' },
		fields: [],
		required: [],
		label: 'Show my background tasks',
		editor: 'Lists the bot\'s own background tasks with their ids and last runs.',
		description:
			'List your own background tasks, the work you do by yourself, each with its id and what starts it, and your last runs.',
	},
	{
		id: 'setup_add',
		of: 'setup',
		fixed: { action: 'add' },
		fields: ['text', 'trigger'],
		required: ['text'],
		label: 'Add background task',
		editor: 'Adds a background task the bot does by itself, with what starts it.',
		description:
			'Add one of your own background tasks from text, written in full because nobody is there to explain it, and trigger, what starts it; none or left out means only the user starts it. Do it only when the user asked. Each task runs in a chat of its own where nobody can answer, with the tools you have, one at a time.',
	},
	{
		id: 'setup_change',
		of: 'setup',
		fixed: { action: 'change' },
		fields: ['id', 'text', 'trigger'],
		required: ['id'],
		label: 'Change background task',
		editor: 'Changes the text or trigger of one of the bot\'s background tasks.',
		description:
			'Set the given text or trigger of your background task with id, from setup_show; what is left out stays, and trigger kind none removes its trigger. Do it only when the user asked.',
	},
	{
		id: 'setup_remove',
		of: 'setup',
		fixed: { action: 'remove' },
		fields: ['id'],
		required: ['id'],
		label: 'Remove background task',
		editor: 'Deletes one of the bot\'s background tasks.',
		description:
			'Delete your background task with id, from setup_show. Do it only when the user asked.',
	},
	{
		id: 'task_list',
		of: 'task',
		fixed: { action: 'list' },
		fields: [],
		required: [],
		label: 'List tasks',
		editor: 'Lists every saved background task with its schedule and state.',
		description:
			'List every persisted background task with its id, name, description, prompt, cron schedule and enabled state. Call it first whenever a task is named but its id is not already known.',
	},
	{
		id: 'task_create',
		of: 'task',
		fixed: { action: 'create' },
		fields: ['request'],
		required: ['request'],
		label: 'Create task',
		editor: 'Saves a new scheduled or on-demand task, disabled until the user enables it.',
		description:
			'Save a new background task from request (name and prompt required; description and cronExpression optional) when the user asks to create, schedule, automate or regularly repeat work. New tasks are saved disabled and with no tools; only the user can choose their tools and enable them, in Settings > Tasks.',
	},
	{
		id: 'task_update',
		of: 'task',
		fixed: { action: 'update' },
		fields: ['taskId', 'request'],
		required: ['taskId', 'request'],
		label: 'Update task',
		editor: 'Changes fields of a saved task; a new prompt or schedule pauses it.',
		description:
			'Change task taskId with only the request fields the user asked to change. Changing the prompt or schedule pauses the task until the user enables it again; you cannot enable tasks.',
	},
	{
		id: 'task_delete',
		of: 'task',
		fixed: { action: 'delete' },
		fields: ['taskId'],
		required: ['taskId'],
		label: 'Delete task',
		editor: 'Permanently removes a saved task; asks the user first.',
		description:
			'Permanently remove task taskId, only on an explicit deletion request. Asks the user first.',
	},
	{
		id: 'task_run',
		of: 'task',
		fixed: { action: 'run' },
		fields: ['taskId'],
		required: ['taskId'],
		label: 'Run task now',
		editor: 'Starts one immediate run of an enabled task; asks the user first.',
		description:
			'Start one immediate run of the enabled task taskId without changing it; disabled tasks cannot be run. Asks the user first.',
	},
];
