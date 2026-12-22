import {
	BookOpen,
	FileText,
	Globe,
	Image as ImageIcon,
	ListTodo,
	Monitor,
	Network,
	Settings,
	Sparkles,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type AgentTool = readonly [name: string, id: string, description: string];

type AgentToolGroup = {
	readonly titleKey: string;
	readonly icon: LucideIcon;
	readonly tools: readonly AgentTool[];
};

const AGENT_TOOL_GROUPS: readonly AgentToolGroup[] = [
	{
		titleKey: 'coordination',
		icon: Network,
		tools: [
			['Bot', 'bot', 'Leads the user\'s bots: creates, changes and deletes them, hands them work, runs their background tasks, reads their chats and types into their terminals.'],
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
			['Subagent', 'subagent', 'Starts up to three subagents for focused tasks.'],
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
		titleKey: 'computer',
		icon: Monitor,
		tools: [['Use computer', 'use_computer', 'Sees the screen and uses apps on this computer, after one approval per chat.']],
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
	'computer',
	'media',
	'knowledge',
	'skills',
	'tasks',
	'coordination',
].map((titleKey) => AGENT_TOOL_GROUPS.find((group) => group.titleKey === titleKey)!);
