import { randomUUID } from 'node:crypto';
import type { ChatHarness } from '../../shared/coding_types';
import { TOOLS_SERVER } from '../../shared/hook';
import type { MemoryService } from '../../shared/memory_types';
import type { CodingSessions } from '../coding/background';
import { currentWorkspace } from '../workspaces/current';
import { excludedFolders } from '../workspaces/excluded';
import type { KeyedMutex } from './mutex';
import { codingRun, type CodingPort } from './runner/coding';
import { withTools } from './runner/offer';
import { runToolCall } from './runner/run_tool_call';
import { filterProfileTools } from './runner/run_tools';
import { serve } from './runner/serve';
import { settle } from './runner/settle';
import type { SessionState } from './session';
import { toTextContent } from './session/session_to_text_content';
import { buildProfileContext, IDENTITY_FILE, SOUL_FILE, USER_FILE } from './system';
import type { RuntimeEvent, RuntimeInput, Tool, ToolCall } from './types';

// What the main agent brings to a chat a coding agent answers in. tools: its own, beside the agent's; note: what the run context
// of a model ends with, told ahead of each message; opening: who answers and where, in place of the main chat's; unattended:
// nobody is at a window to approve a call, so its tools run without asking, as on a model in a chat from a channel; profile: the
// user's profiles go into its instructions.
export interface CodedRun {
	readonly harness: ChatHarness;
	readonly tools: Tool[];
	readonly note?: () => string;
	readonly opening?: string;
	readonly unattended?: boolean;
	readonly coding?: CodingSessions;
	readonly memory?: MemoryService;
	readonly profile?: boolean;
	readonly resources: KeyedMutex;
}

// The main agent's run in a chat a coding agent answers in place of a model. The agent works in the workspace's files with its
// own tools and has the main agent's own beside them. A call of one of those runs as it does for a model: under the settings of
// Settings > Agent > Tools, shown in the chat, and asking the user there when it needs their yes.
// ponytail: the app's built-in tools stay with the models, since a coding agent brings its own for files, commands and the web.
export function codedRun(session: SessionState, input: RuntimeInput, signal: AbortSignal, own: CodedRun): AsyncGenerator<RuntimeEvent> {
	const workspace = currentWorkspace();
	const offered = filterProfileTools(own.tools, 'chat', input.approvalWindowId !== undefined || own.unattended === true);
	const port: CodingPort = {};
	const served = serve(workspace.id, offered, async (name, args) => {
		const call: ToolCall = { id: randomUUID(), name: String(name), args: (args ?? {}) as Record<string, unknown> };
		if (!port.show) return { content: [{ type: 'text', text: 'No turn of this chat is at work, so nothing was run.' }], isError: true };
		await port.show(call, (live) =>
			runToolCall(
				offered.find((tool) => tool.id === name),
				call,
				live,
				session.runContext.fileAccess,
				{
					runId: input.runId ?? session.id,
					...(input.scope ? { scope: input.scope } : {}),
					toolProfile: 'chat',
					...(input.approvalWindowId === undefined ? {} : { windowId: input.approvalWindowId }),
					...(own.coding ? { coding: own.coding } : {}),
					...(own.unattended ? { granted: true } : {}),
				},
				own.resources,
				session.runContext.fileHistory
			)
		);
		const text = call.result ? toTextContent(call.result.content) : 'Cancelled.';
		return { content: [{ type: 'text', text }], ...(call.result && !call.result.isError ? {} : { isError: true as const }) };
	});
	return settle(
		session,
		input,
		signal,
		withTools(session.id, served, async function* (tools) {
			const profile = own.profile ? await buildProfileContext([IDENTITY_FILE, SOUL_FILE, USER_FILE]) : '';
			const excluded = excludedFolders(workspace.id);
			const system = [
				own.opening ??
					"You answer as the user's personal assistant in the main chat of Kucedr, a desktop app on their own computer. They read your replies as you write them; ask them when something is theirs to decide.",
				profile.trim(),
				'What you leave running in the background is stopped when your turn ends, so wait for it in the turn when your reply needs it.',
				offered.length
					? `Beside your own tools you have Kucedr's: ${offered.map((tool) => tool.id).join(', ')}. In your own list their names may start with that of its server, ${TOOLS_SERVER}. When a call of one needs the user's yes, the app asks them in the chat itself, so make the call instead of asking for permission in your reply.`
					: '',
				excluded.length
					? `The user excluded these folders from this workspace: ${JSON.stringify(excluded)}. Do not read, list, search or change anything in them, with any tool or command. When the work needs one of them, say so in your reply instead.`
					: '',
			]
				.filter(Boolean)
				.join('\n\n');
			yield* codingRun(session, input, signal, { harness: own.harness, of: 'chat', system, tools, port, coding: own.coding, memory: own.memory, note: own.note });
		})
	);
}
