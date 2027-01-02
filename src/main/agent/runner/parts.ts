import type { WorkspaceFile } from '../system';
import type { Tool } from '../types';
import type { ToolCallSecurityContext } from './run_tool_call';
import type { AgentMediaModelSettings } from '../../../shared/agent_types';

// What the agent behind a run brings to the run loop. The loop is the same for every agent and knows none of them: each gives its
// own tools, what it has of the rest, its prompt and its approval rules.
export interface RunParts {
	// The agent's own tools beside the built-in ones; on says whether a tool is switched on for this run.
	readonly own?: (on: (id: string) => boolean) => Tool[];
	// The built-in tools this run never has.
	readonly without?: readonly string[];
	// The skills it may load, by name, and the MCP tools it may use, each as mcp__<server id>__<tool name>; unset leaves all.
	readonly skills?: readonly string[];
	readonly mcp?: readonly string[];
	// The tools as this agent has them, made from the ones built for the run.
	readonly shape?: (tools: Tool[]) => Tool[];
	// Whether a tool goes to the agent's subagents too.
	readonly shared?: (tool: Tool) => boolean;
	// The model its subagents run on, when the user picked one other than the run's own.
	readonly subagentModel?: () => AgentMediaModelSettings | undefined;
	// With no window to ask in, the tools that may ask are kept: security decides on each call.
	readonly unattended?: boolean;
	// The profile files that are part of every turn.
	readonly profile?: readonly WorkspaceFile[];
	// The agent's own system prompt in place of the app's.
	readonly prompt?: (tools: readonly Tool[], listed: readonly Tool[], profile: string) => string;
	// What the system prompt ends with.
	readonly ending?: string;
	// What the run context ends with. on: whether the settings and this run's own choice leave a tool on.
	readonly note?: (on: (id: string) => boolean) => string;
	readonly security?: Pick<ToolCallSecurityContext, 'fullAccess' | 'askFirst' | 'answerable' | 'granted'>;
}
