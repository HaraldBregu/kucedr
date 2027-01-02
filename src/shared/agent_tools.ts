import { BOT_FUNCTIONS } from './bot_functions';

export const TOOL_SEARCH_ID = 'tool_search';

export const AGENT_TOOL_PROFILE_IDS = ['chat', 'voice', 'tasks'] as const;

export type AgentToolProfileId = (typeof AGENT_TOOL_PROFILE_IDS)[number];

export const AGENT_PROFILE_MODEL_KEYS = [
	'textToText',
	'textToSpeech',
	'speechToText',
	'realtimeVoice',
	'image',
	'audio',
	'video',
] as const;

export type AgentProfileModelKey = (typeof AGENT_PROFILE_MODEL_KEYS)[number];

export type AgentToolPermission = 'ask' | 'allow' | 'deny';

export interface AgentToolConfiguration {
	permission: AgentToolPermission;
	expiresAt?: string;
	workspace?: string;
	hash?: string;
}

export type AgentToolReference =
	{ kind: 'builtin'; id: string } | { kind: 'mcp'; serverId: string; toolName: string };

export type AgentToolScope = 'read' | 'write' | 'external' | 'spend';

export interface AgentToolGrant {
	tool: AgentToolReference;
	expiresAt?: string;
	workspace?: string;
}

export interface AgentToolUse {
	time: string;
	principal: AgentToolProfileId | 'coder';
	child?: boolean;
	tool: string;
	action?: string;
	scope: AgentToolScope;
	resource: string[];
	decision: 'allow' | 'deny' | 'approve' | 'approve_hour' | 'approve_always' | 'reject';
}

export const REQUIRED_SYSTEM_TOOL_IDS = new Set([
	'ask',
	'profile',
]);

export function isAgentToolConfigurable(tool: AgentToolReference): boolean {
	return tool.kind !== 'builtin' || !REQUIRED_SYSTEM_TOOL_IDS.has(tool.id);
}

export const TASKS_BUILTIN_TOOL_IDS = new Set([
	'read',
	'write',
	'edit',
	'patch',
	'bash',
	'process',
	'search_web',
	'fetch_web_page',
	'use_web_browser',
	'application',
	'channels',
	'knowledge',
	'skill',
	TOOL_SEARCH_ID,
	'task',
	'subagent',
]);

// The tools a voice conversation is never given.
const NO_VOICE_TOOL_IDS = new Set([
	'media',
	'knowledge',
	'bot',
	...BOT_FUNCTIONS,
	'subagent',
	'memory',
	'skill',
	'plugin_tool',
]);

export function isAgentToolAllowedForProfile(
	profileId: AgentToolProfileId,
	tool: AgentToolReference
): boolean {
	if (tool.kind !== 'builtin') return true;
	if (profileId === 'tasks') return TASKS_BUILTIN_TOOL_IDS.has(tool.id);
	if (profileId === 'voice' && (NO_VOICE_TOOL_IDS.has(tool.id) || tool.id.startsWith('mdl__')))
		return false;
	if (tool.id === 'ask') return profileId === 'chat';
	return true;
}

export interface AgentToolProfile {
	tools: Record<string, AgentToolConfiguration>;
	mcp: Record<string, Record<string, AgentToolConfiguration>>;
}
