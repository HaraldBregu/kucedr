import type { ToolShape } from '../../coding/host/protocol';
import type { HookAnswer } from '../../tasks/tasks_hook_state';
import { withinWorkspace } from '../../workspaces/within';
import type { Tool } from '../types';

// The app's tools for a coding agent: what they are, and what answers a request for them in MCP, the protocol every coding
// agent takes tools in.
export interface ServedTools {
	readonly list: readonly ToolShape[];
	readonly answer: (request: Record<string, unknown>) => Promise<HookAnswer>;
}

export type ToolAnswer = { content: { type: 'text'; text: string }[]; isError?: true };

const VERSION = '2025-06-18';

// tools: those the agent is told of; call: what runs one of them. Each request stands alone, so an app that started again in the
// middle of a turn answers the next one as if nothing had been.
export function serve(workspaceId: string, tools: readonly Tool[], call: (name: unknown, input: unknown) => Promise<ToolAnswer>): ServedTools {
	const list = tools.map(({ id, description, schema }) => ({ name: id, description, inputSchema: { ...schema, type: 'object' as const } }));
	return {
		list,
		answer: async ({ id, method, params }) => {
			// A notification wants no answer.
			if (id === undefined) return 202;
			const { protocolVersion, name, arguments: input } = (params ?? {}) as Record<string, unknown>;
			const result =
				method === 'initialize'
					? { protocolVersion: typeof protocolVersion === 'string' ? protocolVersion : VERSION, capabilities: { tools: {} }, serverInfo: { name: 'kucedr', version: '1.0.0' } }
					: method === 'tools/list'
						? { tools: list }
						: method === 'tools/call'
							? await withinWorkspace(workspaceId, () => call(name, input))
							: method === 'ping'
								? {}
								: undefined;
			return { status: 200, json: { jsonrpc: '2.0', id, ...(result ? { result } : { error: { code: -32601, message: `Method not found: ${String(method)}` } }) } };
		},
	};
}
