import {
	BookOpen,
	FileText,
	Globe,
	Image as ImageIcon,
	ListTodo,
	Network,
	Radio,
	Settings,
	Sparkles,
} from '@kucedr/icons';
import type { IconComponent } from '@kucedr/icons';

type AgentTool = readonly [name: string, id: string, description: string];

type AgentToolGroup = {
	readonly titleKey: string;
	readonly icon: IconComponent;
	readonly tools: readonly AgentTool[];
};

const AGENT_TOOL_GROUPS: readonly AgentToolGroup[] = [
	{
		titleKey: 'coordination',
		icon: Network,
		tools: [
			['Bot', 'bot', 'Leads the user\'s bots: creates, changes and deletes them, hands them work, runs their background tasks, reads their chats and types into their terminals.'],
			['Create bot', 'bot_create', 'Makes new bots.'],
			['Change bot', 'bot_update', 'Changes a bot: its description, model, tools and background tasks.'],
			['Delete bot', 'bot_delete', 'Deletes bots with their memory.'],
			['Change bot task', 'bot_task', 'Adds, changes or deletes one background task of a bot.'],
			['List bots', 'bot_list', 'Lists the bots with what they do, their background tasks and jobs.'],
			['Show bot', 'bot_show', 'Shows one bot whole: description, avatar, model, tools and tasks.'],
			['Read bot chats', 'bot_read', 'Reads what a bot has done: its chats, last runs and what it remembers.'],
			['Bot job status', 'bot_status', 'Shows where a bot\'s jobs are.'],
			['Send task to bot', 'bot_send', 'Hands a bot a task, or answers a waiting bot.'],
			['Run bot task', 'bot_run', 'Starts one of a bot\'s background tasks now.'],
			['Answer bot\'s coding agent', 'bot_answer', 'Answers a permission or question from a bot\'s coding agent so it can go on.'],
			['Type in bot terminal', 'bot_type', 'Types into the terminal a bot\'s coding agent runs in.'],
			['Stop bot', 'bot_stop', 'Cancels a bot\'s open jobs, or only one of them.'],
		],
	},
	{
		titleKey: 'core',
		icon: FileText,
		tools: [
			['Read file', 'read', 'Reads file contents from the workspace.'],
			['Write file', 'write', 'Creates or replaces a file in the workspace.'],
			['Edit file', 'edit', 'Makes a targeted text edit to an existing file, or undoes and redoes file changes.'],
			['Apply patch', 'patch', 'Applies a structured patch to one or more files.'],
			['Execute command', 'bash', 'Runs a shell command in the workspace.'],
			['Manage process', 'process', 'Inspects, waits for, or stops managed processes.'],
			['Subagent', 'subagent', 'Starts up to nine subagents for focused tasks.'],
		],
	},
	{
		titleKey: 'web',
		icon: Globe,
		tools: [
			['Fetch web page', 'fetch_web_page', 'Retrieves and reads a web page by URL.'],
			[
				'Use web browser',
				'use_web_browser',
				'Controls a browser to navigate and interact with websites.',
			],
		],
	},
	{
		titleKey: 'media',
		icon: ImageIcon,
		tools: [
			['Create media', 'media', 'Generates images, videos, music and sound effects from instructions.'],
		],
	},
	{
		titleKey: 'knowledge',
		icon: BookOpen,
		tools: [
			[
				'Knowledge',
				'knowledge',
				'Searches the selected knowledge for relevant content.',
			],
		],
	},
	{
		titleKey: 'tasks',
		icon: ListTodo,
		tools: [['Task', 'task', 'Lists, creates, changes, deletes and runs scheduled background tasks.']],
	},
	{
		titleKey: 'channels',
		icon: Radio,
		tools: [['Channels', 'channels', 'Lists the chat apps the user reaches the app from, shows their state and sends messages to the people linked to them.']],
	},
	{
		titleKey: 'skills',
		icon: Sparkles,
		tools: [['Skill', 'skill', 'Lists skills, loads one into the chat and unloads it when its task is done.']],
	},
	{
		titleKey: 'system',
		icon: Settings,
		tools: [
			['Profile', 'profile', 'Reads or updates the assistant identity, the assistant soul and the user profile, and completes the initial setup.'],
			['Memory', 'memory', 'Looks up facts in memory, and saves or deletes them when the user asks.'],
			['Request user input', 'ask', 'Asks the user for information needed to continue.'],
			['Application', 'application', 'Reads the application settings, runs plugin scripts and records the microphone, camera or screen.'],
			['Plugin', 'plugin_tool', 'Lists installed and registry plugins, reads one plugin, and installs, updates and uninstalls plugins from the registry.'],
		],
	},
] as const;

export const ORDERED_AGENT_TOOL_GROUPS = [
	'system',
	'core',
	'web',
	'media',
	'knowledge',
	'skills',
	'tasks',
	'channels',
	'coordination',
].map((titleKey) => AGENT_TOOL_GROUPS.find((group) => group.titleKey === titleKey)!);
