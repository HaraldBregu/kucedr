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
			['Subagent', 'subagent', 'Starts up to three subagents for focused tasks.'],
			['Agent', 'agent', 'Starts and manages agents, such as coding agents, that work in the background.'],
		],
	},
	{
		titleKey: 'core',
		icon: FileText,
		tools: [
			['Read file', 'read', 'Reads file contents from the workspace.'],
			['Write file', 'write', 'Creates or replaces a file in the workspace.'],
			['Edit file', 'edit', 'Makes a targeted text edit to an existing file.'],
			['Apply patch', 'patch', 'Applies a structured patch to one or more files.'],
			['File history', 'history', 'Undoes or redoes the most recent tracked file operation.'],
			['Plan', 'plan', "Lays out a plan for a goal and records each step's outcome, without running anything."],
			['Execute command', 'bash', 'Runs a shell command in the workspace.'],
			['Manage process', 'process', 'Inspects, waits for, or stops managed processes.'],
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
			['Use computer', 'use_computer', 'Reads and uses apps on this computer, after approval per app.'],
		],
	},
	{
		titleKey: 'media',
		icon: ImageIcon,
		tools: [
			['Create image', 'create_image', 'Generates or edits an image from instructions.'],
			['Create video', 'create_video', 'Generates a video from instructions.'],
			['Create sound', 'create_sound', 'Generates audio or music from instructions.'],
		],
	},
	{
		titleKey: 'recording',
		icon: Monitor,
		tools: [
			[
				'Record',
				'record',
				'Starts, checks and stops microphone, camera and screen recordings, letting the user pick the screen or window.',
			],
		],
	},
	{
		titleKey: 'knowledge',
		icon: BookOpen,
		tools: [
			[
				'Query knowledge',
				'query_knowledge',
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
		tools: [['Skill', 'skill', 'Lists skills and loads one with its allowed tools for the current run.']],
	},
	{
		titleKey: 'system',
		icon: Settings,
		tools: [
			['Profile', 'profile', 'Reads or updates the assistant identity, the assistant soul and the user profile.'],
			['Memory', 'memory', 'Saves or deletes facts in memory when the user asks.'],
			['Request user input', 'ask', 'Asks the user for information needed to continue.'],
			['Complete bootstrap', 'complete_bootstrap', 'Marks initial agent setup as complete.'],
		],
	},
] as const;

export const ORDERED_AGENT_TOOL_GROUPS = [
	'system',
	'core',
	'web',
	'media',
	'recording',
	'knowledge',
	'skills',
	'tasks',
	'coordination',
].map((titleKey) => AGENT_TOOL_GROUPS.find((group) => group.titleKey === titleKey)!);
