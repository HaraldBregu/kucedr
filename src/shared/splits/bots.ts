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
			'List the user\'s other bots with their detail (specialization), the start of what they do, their background tasks with what starts them, their jobs by session and what they are working on. Bots marked network belong to other people and come from the online registry; pass query to search them by name or description.',
	},
	{
		id: 'bot_show',
		of: 'bot',
		fixed: { action: 'show' },
		fields: ['name'],
		required: ['name'],
		label: 'Show bot',
		editor: 'Shows one bot whole: description, avatar, model, tools and tasks.',
		description:
			'Show one bot whole: its detail, full description, avatar, model, skills, tools, MCP tools, folder and background tasks, plus its jobs. name is the bot name from bot_list, or the id of a network bot.',
	},
	{
		id: 'bot_send',
		of: 'bot',
		fixed: { action: 'send' },
		fields: ['name', 'text', 'session', 'harness'],
		required: ['name', 'text'],
		label: 'Send task to bot',
		editor: 'Hands a bot a task, or answers a waiting bot, and returns at once.',
		description:
			'Start a bot on a task and return at once with the job\'s session; the bot sees nothing of this chat, so text must carry everything it needs. Without harness it answers through its own model; with harness a coding agent, such as claude or codex, does the task as that bot in a new chat with its own tools for files and commands, so pass it for work in files or code or when you were told which agent to use, and leave it out with a session. You are told in this chat when it finishes, fails or has a question, so do not poll; a waiting bot gets your answer through send, with the job\'s session, and passing an ended job\'s session continues that conversation. name is the bot name from bot_list, or a network bot\'s id, whose task leaves this device and asks the user first.',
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
		id: 'terminal_open',
		of: 'terminal',
		fixed: { action: 'open' },
		fields: ['agent', 'text', 'session'],
		required: ['text'],
		label: 'Open terminal',
		editor: 'Opens a terminal where a coding agent, such as Claude Code or Codex, does a task as this bot. It changes files and runs commands without asking you.',
		description:
			'Open a terminal on the user\'s computer where a coding agent\'s own program does a task as you, with your description, memory and notes, in your folder, and return at once with its session. Use it for work in files or code that such an agent does better than you, or when the user asks for one. agent is claude, codex, pi, cline or opencode, and its program must be installed. It sees nothing of this chat, so text must carry everything it needs. It changes files and runs commands without asking the user, so hand it only work they want done. You are told in this chat when it finishes, fails or has a question, so do not poll: go on with what you can or end your turn. With session, from an earlier terminal_open, text goes to that terminal instead: the answer to its question, or what to do next.',
	},
	{
		id: 'terminal_stop',
		of: 'terminal',
		fixed: { action: 'stop' },
		fields: ['session'],
		required: ['session'],
		label: 'Stop terminal',
		editor: 'Stops the work in a terminal this bot opened.',
		description: 'Stop the work in a terminal you opened, by its session from terminal_open.',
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
		fields: ['text', 'trigger', 'also'],
		required: ['text'],
		label: 'Add background task',
		editor: 'Adds a background task the bot does by itself, with what starts it.',
		description:
			'Add one of your own background tasks from text, written in full because nobody is there to explain it, and trigger, what starts it, with further triggers under also when any one of several starts it; none or left out means it runs only when the user or the main agent starts it. Do it only when the user asked. Each task runs in a chat of its own where nobody can answer, with the tools you have, and may run beside your other work.',
	},
	{
		id: 'setup_change',
		of: 'setup',
		fixed: { action: 'change' },
		fields: ['id', 'text', 'trigger', 'also'],
		required: ['id'],
		label: 'Change background task',
		editor: 'Changes the text or triggers of one of the bot\'s background tasks.',
		description:
			'Set the given text, trigger or also (its further triggers) of your background task with id, from setup_show; what is left out stays, and trigger kind none removes all its triggers. Do it only when the user asked.',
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
];
