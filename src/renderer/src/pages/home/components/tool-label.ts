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

export function toolPartLabel(tool: AgentToolPart): string {
	if (tool.displayName) return tool.displayName;

	const mcp = mcpParts(tool.type);
	const google = googleService(tool);
	if (mcp && google) return `${google.name} · ${mcp.tool}`;
	if (mcp) return `${mcp.server.charAt(0).toUpperCase()}${mcp.server.slice(1)} · ${mcp.tool}`;

	const input = isRecord(tool.input) ? tool.input : {};
	const type = tool.type.toLowerCase();

	const task = TASK_TOOL_LABELS[type];
	if (task) return isToolRunning(tool) ? task.running : task.done;

	if (type === 'subagent' || type === 'subagents') {
		if (isToolRunning(tool)) {
			const tasks =
				isRecord(tool.input) && Array.isArray(tool.input.tasks) ? tool.input.tasks.length : 0;
			return tasks > 1 ? `Delegating ${tasks} tasks…` : 'Delegating task to a subagent…';
		}
		const outcome = delegationOutcome(tool);
		if (outcome.count > 1) {
			return outcome.completed === outcome.count
				? `${outcome.count} subagents completed`
				: `${outcome.completed}/${outcome.count} subagents completed`;
		}
		if (outcome.status === 'cancelled') return 'Subagent cancelled';
		if (outcome.status === 'failed') return 'Subagent failed';
		if (outcome.status === 'exhausted') return 'Subagent budget exhausted';
		return 'Subagent completed';
	}

	if (type === 'coding') {
		const labels: Record<string, [string, string]> = {
			harnesses: ['Listing coding agents…', 'Listed coding agents'],
			start: ['Starting coding agent…', 'Started coding agent'],
			status: ['Checking coding agent…', 'Checked coding agent'],
			send: ['Sending to coding agent…', 'Sent to coding agent'],
			stop: ['Stopping coding agent…', 'Stopped coding agent'],
			sessions: ['Listing coding sessions…', 'Listed coding sessions'],
		};
		const label = labels[stringArg(input, 'action') ?? ''] ?? ['Coding agent…', 'Coding agent'];
		return isToolRunning(tool) ? label[0] : label[1];
	}

	if (type === 'read') {
		const path = stringArg(input, 'path', 'file_path', 'filepath');
		if (path) return `Read ${basename(path)}`;
	}

	if (type === 'grep' || type === 'search') {
		const pattern = stringArg(input, 'pattern', 'query');
		if (pattern) return `Searched codebase for "${pattern}"`;
		return 'Searched codebase';
	}

	if (type === 'load_skill') {
		const name = stringArg(input, 'name');
		return name ? `Using skill '${name}'` : 'Using skill';
	}

	if (type === 'list_dir') {
		const path = stringArg(input, 'path');
		if (path) return `Listed ${basename(path)}`;
	}

	return capitalizeType(tool.type);
}

export function isToolRunning(tool: AgentToolPart): boolean {
	return tool.state === 'input-streaming' || tool.state === 'input-available';
}

export function toolActivityLabel(tool: AgentToolPart): string {
	const t = tool.type.toLowerCase();
	if (t === 'read') return 'Reading file…';
	if (t === 'edit' || t === 'patch' || t === 'write') return 'Writing file…';
	if (t === 'bash' || t === 'process') return 'Running command…';
	if (t === 'grep' || t === 'search') return 'Searching files…';
	if (t === 'list_dir') return 'Browsing folder…';
	if (t === 'load_skill' || t.includes('skill')) return 'Loading skill…';
	if (t === 'subagent' || t === 'subagents') return 'Delegating task…';
	if (t === 'coding') return 'Working with coding agent…';
	if (t === 'search_web') return 'Searching on web…';
	if (t === 'use_web_browser' || t === 'fetch_web_page') return 'Browsing web…';
	if (t === 'use_computer') return 'Using computer…';
	return 'Working…';
}

const TOOL_DETAILS: Record<string, readonly [name: string, key: string, verb?: string]> = {
	read: ['Read file', 'path'],
	write: ['Write file', 'path', 'Writing'],
	edit: ['Edit file', 'path', 'Editing'],
	bash: ['Execute command', 'command', 'Running'],
	search_web: ['Search web', 'query', 'Searching'],
	fetch_web_page: ['Fetch web page', 'url', 'Loading'],
	create_image: ['Text to image', 'prompt', 'Generating'],
	create_video: ['Text to video', 'prompt', 'Generating'],
	create_sound: ['Text to sound', 'prompt', 'Generating'],
	create_task: ['Create task', 'name'],
	remember: ['Remember', 'fact'],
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

export function toolName(tool: AgentToolPart): string {
	return TOOL_DETAILS[tool.type.toLowerCase()]?.[0] ?? toolPartLabel(tool);
}

export function toolSummary(tool: AgentToolPart): string | undefined {
	const key = TOOL_DETAILS[tool.type.toLowerCase()]?.[1];
	const value = key && isRecord(tool.input) ? stringArg(tool.input, key) : undefined;
	if (!value) return undefined;
	if (key === 'path') return basename(value);
	if (key === 'url') return value.replace(/^https?:\/\//, '');
	return value;
}

export function toolVerb(tool: AgentToolPart): string | undefined {
	return TOOL_DETAILS[tool.type.toLowerCase()]?.[2];
}

export function toolResult(tool: AgentToolPart): { added?: number; removed?: number; text?: string } | undefined {
	if (tool.state !== 'output-available') return undefined;
	const type = tool.type.toLowerCase();
	const input = isRecord(tool.input) ? tool.input : {};
	const output = parsed(tool.output ?? tool.outputText);
	if (type === 'search_web' && isRecord(output) && Array.isArray(output.results))
		return { text: `${output.results.length} results` };
	if (type === 'read' && typeof output === 'string') return { text: `${lineCount(output)} lines` };
	if (type === 'edit')
		return {
			added: lineCount(stringArg(input, 'newText') ?? ''),
			removed: lineCount(stringArg(input, 'oldText') ?? ''),
		};
	if (type === 'write') return { added: lineCount(stringArg(input, 'content') ?? '') };
	if (type === 'create_task') return { text: 'Scheduled' };
	return undefined;
}

export function commandOutput(tool: AgentToolPart): string {
	const output = parsed(tool.output ?? tool.outputText);
	if (isRecord(output))
		return [output.stdout, output.stderr].filter((part) => typeof part === 'string' && part).join('\n');
	return typeof output === 'string' ? output : '';
}
