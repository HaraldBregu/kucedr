import type { TFunction } from 'i18next';
import { googleService } from '@/components/prompt-kit/google';
import { TASK_TOOL_LABELS } from '@/components/prompt-kit/task';
import type { AgentToolPart } from '../context';

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function basename(path: string): string {
	const normalized = path.replace(/\\/g, '/');
	const parts = normalized.split('/');
	return parts[parts.length - 1] || path;
}

function stringArg(input: Record<string, unknown>, ...keys: string[]): string | undefined {
	for (const key of keys) {
		const value = input[key];
		if (typeof value === 'string' && value.length > 0) return value;
	}
	return undefined;
}

function capitalizeType(type: string): string {
	const normalized = type.replace(/_/g, ' ');
	return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function mcpParts(type: string): { server: string; tool: string } | undefined {
	if (!type.toLowerCase().startsWith('mcp__')) return undefined;
	const segments = type.split('__');
	if (segments.length < 3) return undefined;
	return { server: segments[1], tool: segments.slice(2).join('__') };
}

function delegationOutcome(tool: AgentToolPart): {
	status?: string;
	count: number;
	completed: number;
} {
	let output = tool.output;
	if (typeof output === 'string') {
		try {
			output = JSON.parse(output);
		} catch {
			return { count: 0, completed: 0 };
		}
	}
	if (Array.isArray(output)) {
		const completed = output.filter((item) => isRecord(item) && item.status === 'completed').length;
		return { count: output.length, completed };
	}
	return isRecord(output) && typeof output.status === 'string'
		? { status: output.status, count: 1, completed: output.status === 'completed' ? 1 : 0 }
		: { count: 0, completed: 0 };
}

export function toolPartLabel(tool: AgentToolPart, t: TFunction): string {
	if (tool.displayName) return t(`agentTools.names.${tool.displayName}`, { defaultValue: tool.displayName });

	const mcp = mcpParts(tool.type);
	const google = googleService(tool);
	if (mcp && google) return `${google.name} · ${mcp.tool}`;
	if (mcp) return `${mcp.server.charAt(0).toUpperCase()}${mcp.server.slice(1)} · ${mcp.tool}`;

	const input = isRecord(tool.input) ? tool.input : {};
	const type = tool.type.toLowerCase();

	const task = TASK_TOOL_LABELS[type === 'task' ? `task:${stringArg(input, 'action') ?? ''}` : type];
	if (task) return t(isToolRunning(tool) ? task.running : task.done);

	if (type === 'subagent' || type === 'subagents') {
		if (isToolRunning(tool)) {
			const tasks =
				isRecord(tool.input) && Array.isArray(tool.input.tasks) ? tool.input.tasks.length : 0;
			return tasks > 1 ? t('toolActivity.delegatingTasks', { count: tasks, defaultValue: 'Delegating {{count}} tasks…' }) : t('toolActivity.delegatingToSubagent', 'Delegating task to a subagent…');
		}
		const outcome = delegationOutcome(tool);
		if (outcome.count > 1) {
			return outcome.completed === outcome.count
				? t('toolActivity.subagentsCompleted', { count: outcome.count, defaultValue: '{{count}} subagents completed' })
				: t('toolActivity.someSubagentsCompleted', {
						completed: outcome.completed,
						total: outcome.count,
						defaultValue: '{{completed}}/{{total}} subagents completed',
					});
		}
		if (outcome.status === 'cancelled') return t('toolActivity.subagentCancelled', 'Subagent cancelled');
		if (outcome.status === 'failed') return t('toolActivity.subagentFailed', 'Subagent failed');
		if (outcome.status === 'exhausted') return t('toolActivity.subagentExhausted', 'Subagent budget exhausted');
		return t('toolActivity.subagentCompleted', 'Subagent completed');
	}

	if (type === 'agent') {
		const labels: Record<string, [string, string]> = {
			agents: [t('toolActivity.agent.listing', 'Listing agents…'), t('toolActivity.agent.listed', 'Listed agents')],
			start: [t('toolActivity.agent.starting', 'Starting agent…'), t('toolActivity.agent.started', 'Started agent')],
			status: [t('toolActivity.agent.checking', 'Checking agent…'), t('toolActivity.agent.checked', 'Checked agent')],
			send: [t('toolActivity.agent.sending', 'Sending to agent…'), t('toolActivity.agent.sent', 'Sent to agent')],
			stop: [t('toolActivity.agent.stopping', 'Stopping agent…'), t('toolActivity.agent.stopped', 'Stopped agent')],
			sessions: [t('toolActivity.agent.listingSessions', 'Listing agent sessions…'), t('toolActivity.agent.listedSessions', 'Listed agent sessions')],
		};
		const label = labels[stringArg(input, 'action') ?? ''] ?? [t('toolActivity.agent.working', 'Agent…'), t('toolActivity.agent.worked', 'Agent')];
		return isToolRunning(tool) ? label[0] : label[1];
	}

	if (type === 'read') {
		const path = stringArg(input, 'path', 'file_path', 'filepath');
		if (path) return t('toolActivity.read', { file: basename(path), defaultValue: 'Read {{file}}' });
	}

	if (type === 'grep' || type === 'search') {
		const pattern = stringArg(input, 'pattern', 'query');
		if (pattern) return t('toolActivity.searchedFor', { pattern, defaultValue: 'Searched codebase for "{{pattern}}"' });
		return t('toolActivity.searched', 'Searched codebase');
	}

	if (type === 'skill') {
		if (stringArg(input, 'action') === 'list') return t('toolActivity.listedSkills', 'Listed skills');
		const name = stringArg(input, 'name');
		if (stringArg(input, 'action') === 'unload') return name ? t('toolActivity.finishedWithSkillName', { name, defaultValue: "Finished with skill '{{name}}'" }) : t('toolActivity.finishedWithSkill', 'Finished with skill');
		return name ? t('toolActivity.usingSkillName', { name, defaultValue: "Using skill '{{name}}'" }) : t('toolActivity.usingSkill', 'Using skill');
	}

	if (type === 'list_dir') {
		const path = stringArg(input, 'path');
		if (path) return t('toolActivity.listed', { folder: basename(path), defaultValue: 'Listed {{folder}}' });
	}

	return capitalizeType(tool.type);
}

export function isToolRunning(tool: AgentToolPart): boolean {
	return tool.state === 'input-streaming' || tool.state === 'input-available';
}

export function toolActivityLabel(tool: AgentToolPart, t: TFunction): string {
	const type = tool.type.toLowerCase();
	if (type === 'read') return t('toolActivity.readingFile', 'Reading file…');
	if (type === 'edit' || type === 'patch' || type === 'write') return t('toolActivity.writingFile', 'Writing file…');
	if (type === 'bash' || type === 'process') return t('toolActivity.runningCommand', 'Running command…');
	if (type === 'grep' || type === 'search') return t('toolActivity.searchingFiles', 'Searching files…');
	if (type === 'list_dir') return t('toolActivity.browsingFolder', 'Browsing folder…');
	if (type.includes('skill')) return t('toolActivity.loadingSkill', 'Loading skill…');
	if (type === 'subagent' || type === 'subagents') return t('toolActivity.delegatingTask', 'Delegating task…');
	if (type === 'agent') return t('toolActivity.workingWithAgent', 'Working with agent…');
	if (type === 'search_web') return t('toolActivity.searchingWeb', 'Searching on web…');
	if (type === 'use_web_browser' || type === 'fetch_web_page') return t('toolActivity.browsingWeb', 'Browsing web…');
	if (type === 'use_computer') return t('toolActivity.usingComputer', 'Using computer…');
	return t('toolActivity.working', 'Working…');
}

const TOOL_DETAILS: Record<string, readonly [name: string, keys: readonly string[], verb?: string]> = {
	read: ['Read file', ['path'], 'Reading'],
	write: ['Write file', ['path'], 'Writing'],
	edit: ['Edit file', ['path'], 'Editing'],
	patch: ['Apply patch', [], 'Applying'],
	bash: ['Execute command', ['command'], 'Running'],
	process: ['Manage process', ['action'], 'Running'],
	search_web: ['Search web', ['query'], 'Searching'],
	fetch_web_page: ['Fetch web page', ['url'], 'Loading'],
	use_web_browser: ['Use web browser', ['url', 'action'], 'Browsing'],
	use_computer: ['Use computer', ['action'], 'Working'],
	media: ['Create media', ['prompt'], 'Generating'],
	memory: ['Memory', ['fact', 'action'], 'Saving'],
	knowledge: ['Knowledge', ['query', 'action'], 'Searching'],
	application: ['Application', ['action'], 'Working'],
	profile: ['Profile', ['action'], 'Working'],
	bot: ['Bot', ['name', 'action'], 'Working'],
	plugin_tool: ['Plugin', ['action'], 'Working'],
};

function parsed(value: unknown): unknown {
	if (typeof value !== 'string') return value;
	try {
		return JSON.parse(value);
	} catch {
		return value;
	}
}

function lineCount(text: string): number {
	return text.length === 0 ? 0 : text.split('\n').length;
}

export function toolName(tool: AgentToolPart, t: TFunction): string {
	const name = TOOL_DETAILS[tool.type.toLowerCase()]?.[0];
	return name ? t(`agentTools.names.${name}`, { defaultValue: name }) : toolPartLabel(tool, t);
}

export function toolSummary(tool: AgentToolPart): string | undefined {
	const keys = TOOL_DETAILS[tool.type.toLowerCase()]?.[1] ?? [];
	const input = isRecord(tool.input) ? tool.input : {};
	const patched = tool.type.toLowerCase() === 'patch' && stringArg(input, 'input')?.match(/\*\*\* (?:Add|Update|Delete) File: (.+)/)?.[1];
	if (patched) return basename(patched.trim());
	const key = keys.find((name) => stringArg(input, name));
	const value = key && stringArg(input, key);
	if (!value) return undefined;
	if (key === 'path') return basename(value);
	if (key === 'url') return value.replace(/^https?:\/\//, '');
	return value;
}

export function toolVerb(tool: AgentToolPart, t: TFunction): string | undefined {
	const verb = TOOL_DETAILS[tool.type.toLowerCase()]?.[2];
	return verb && t(`toolActivity.verbs.${verb.toLowerCase()}`, { defaultValue: verb });
}

export function toolResult(
	tool: AgentToolPart,
	t: TFunction
): { added?: number; removed?: number; text?: string; failed?: boolean } | undefined {
	if (tool.state !== 'output-available') return undefined;
	const type = tool.type.toLowerCase();
	const input = isRecord(tool.input) ? tool.input : {};
	const output = parsed(tool.output ?? tool.outputText);
	if (type === 'search_web' && isRecord(output) && Array.isArray(output.results))
		return { text: t('toolActivity.results', { count: output.results.length, defaultValue: '{{count}} results' }) };
	if (type === 'read' && typeof output === 'string') return { text: t('toolActivity.lines', { count: lineCount(output), defaultValue: '{{count}} lines' }) };
	if (type === 'edit') {
		const edits = Array.isArray(input.edits) ? input.edits.filter(isRecord) : [input];
		return {
			added: edits.reduce((sum, edit) => sum + lineCount(stringArg(edit, 'newText') ?? ''), 0),
			removed: edits.reduce((sum, edit) => sum + lineCount(stringArg(edit, 'oldText') ?? ''), 0),
		};
	}
	if (type === 'write') return { added: lineCount(stringArg(input, 'content') ?? '') };
	if (type === 'task' && stringArg(input, 'action') === 'create') return { text: t('toolActivity.scheduled', 'Scheduled') };
	if (type === 'memory' && stringArg(input, 'action') === 'remember') return { text: t('toolActivity.saved', 'Saved') };
	if (type === 'bash') {
		const exitCode = isRecord(output) ? output.exitCode : undefined;
		if (typeof exitCode === 'number' && exitCode !== 0) return { text: t('toolActivity.exit', { code: exitCode, defaultValue: 'Exit {{code}}' }), failed: true };
		return { text: t('toolActivity.lines', { count: lineCount(commandOutput(tool).trimEnd()), defaultValue: '{{count}} lines' }) };
	}
	return undefined;
}

export function commandOutput(tool: AgentToolPart): string {
	const output = parsed(tool.output ?? tool.outputText);
	if (isRecord(output))
		return [output.output, output.stdout, output.stderr].filter((part) => typeof part === 'string' && part).join('\n');
	return typeof output === 'string' ? output : '';
}
