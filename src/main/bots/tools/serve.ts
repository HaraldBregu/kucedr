import { untrusted } from '../../agent/runner/untrusted';
import type { Tool } from '../../agent/types';
import type { ToolShape } from '../../coding/host/protocol';
import type { HookAnswer } from '../../tasks/tasks_hook_state';
import { mainCall } from '../../../shared/main_call';
import { withinWorkspace } from '../../workspaces/within';

// The app's tools for a bot on a coding agent: what they are, and what answers a request for them in MCP, the protocol every coding
// agent takes tools in.
export interface BotTools {
	readonly list: readonly ToolShape[];
	readonly answer: (request: Record<string, unknown>) => Promise<HookAnswer>;
}

const VERSION = '2025-06-18';

// tools: those the bot has, all of them or the ones its present turn may use. Each request stands alone, so an app that started
// again in the middle of a turn answers the next one as if nothing had been.
export function serveTools(workspaceId: string, tools: (all: boolean) => readonly Tool[], askFirst: () => readonly string[]): BotTools {
	const list = tools(true).map(({ id, description, schema }) => ({ name: id, description, inputSchema: { ...schema, type: 'object' as const } }));
	const call = async (name: unknown, input: unknown): Promise<{ content: { type: 'text'; text: string }[]; isError?: true }> => {
		try {
			const tool = tools(false).find((item) => item.id === name);
			if (!tool) throw new Error(`${String(name)} cannot be used here.`);
			const given = tool.parseInput(input ?? {});
			const { capability } = tool;
			if (askFirst().includes(tool.id) || (typeof capability === 'function' ? capability(given) : capability)?.approval)
				throw new Error(`${tool.id}: this needs the user's yes, which cannot be asked for here. Say in your reply what you wanted to do; it works in the bot's own chat, where the user is asked.`);
			const output = JSON.stringify((await tool.run(given)) ?? null);
			return { content: [{ type: 'text', text: untrusted(tool, output, mainCall(tool.id, input).input.action) }] };
		} catch (error) {
			return { content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }], isError: true };
		}
	};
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
