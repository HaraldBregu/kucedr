import type { RuntimeEvent, Tool, ToolCall } from '../types';
import type { FileAccessContext } from '../context';
import { runToolCall, type ToolCallSecurityContext } from './run_tool_call';
import type { KeyedMutex } from '../mutex';
import { TOOL_SEARCH_ID } from '../../../shared/agent_tools';
import type { FileHistory } from '../history/types';
import { mcpAuthorizationStopped } from './mcp_authorization_stopped';
import { skipToolCalls } from './skip';
import { together } from './together';
import { mainCall } from '../../../shared/main_call';

const SERIAL = new Set(['ask', 'subagent', 'skill', TOOL_SEARCH_ID]);

export async function* runToolCalls(
	tools: Tool[],
	toolCalls: ToolCall[],
	signal?: AbortSignal,
	context?: FileAccessContext,
	security?: ToolCallSecurityContext,
	resources?: KeyedMutex,
	history?: FileHistory,
	eligible: readonly Tool[] = []
): AsyncGenerator<RuntimeEvent, void> {
	const resolve = (toolCall: ToolCall): Tool | 'unloaded' | undefined =>
		tools.find((candidate) => candidate.id === toolCall.name) ??
		(eligible.some((candidate) => candidate.id === toolCall.name) ? 'unloaded' : undefined);
	const shared = (tool: Tool | 'unloaded' | undefined): boolean =>
		typeof tool === 'object' && tool.readOnly === true && !SERIAL.has(mainCall(tool.id, {}).name);
	let index = 0;
	while (index < toolCalls.length) {
		const group = [toolCalls[index]];
		const resolved = [resolve(toolCalls[index])];
		index += 1;
		while (index < toolCalls.length && shared(resolved[0]) && shared(resolve(toolCalls[index]))) {
			group.push(toolCalls[index]);
			resolved.push(resolve(toolCalls[index]));
			index += 1;
		}
		yield* together(
			group.map((toolCall, member) =>
				runToolCall(resolved[member], toolCall, signal, context, security, resources, history)
			)
		);
		if (
			signal?.aborted ||
			group.some(
				(toolCall) =>
					mcpAuthorizationStopped(toolCall) ||
					(security?.windowId !== undefined &&
						Boolean(toolCall.result?.authorizationRequired))
			)
		) break;
		if (group[0].name === 'workspace' && mainCall(group[0].name, group[0].args).input.action === 'switch') {
			yield* skipToolCalls(toolCalls.slice(index), 'Not run: it came after the workspace switch. Call it again where it belongs if it is still needed.');
			break;
		}
	}
}
