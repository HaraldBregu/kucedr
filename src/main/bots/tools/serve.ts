import { serve, type ServedTools } from '../../agent/runner/serve';
import { untrusted } from '../../agent/runner/untrusted';
import type { Tool } from '../../agent/types';
import { mainCall } from '../../../shared/main_call';

// The app's tools for a bot on a coding agent.
export type BotTools = ServedTools;

// tools: those the bot has, all of them or the ones its present turn may use.
export function serveTools(workspaceId: string, tools: (all: boolean) => readonly Tool[], askFirst: () => readonly string[]): BotTools {
	return serve(workspaceId, tools(true), async (name, input) => {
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
	});
}
