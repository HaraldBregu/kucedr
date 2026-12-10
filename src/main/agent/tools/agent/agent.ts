import { z } from 'zod';
import { CODING_THINKING_LEVELS } from '../../../../shared/coding_types';
import { executionScope } from '../../execution/scope';
import { tool } from '../tool';
import type { Tool } from '../../types';
import type { CodingSessions } from '../../../coding/background';
import { resolveUserPath } from '../../../shared/user_path';
import { currentWorkspace } from '../../../workspaces/current';

const inputSchema = z.object({
	action: z
		.enum(['agents', 'models', 'start', 'status', 'send', 'stop', 'sessions', 'log', 'delete'])
		.describe('agents|models|start|status|send|stop|sessions|log|delete'),
	name: z
		.string()
		.optional()
		.describe('start/models: the agent name from `agents`. Defaults to the default agent.'),
	type: z.string().optional().describe('start: the agent type from `agents`, such as coding.'),
	model: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe("start: a model id from `models`. Defaults to the agent's model in Settings > Coding."),
	folder: z
		.string()
		.optional()
		.describe('start: project folder, relative to the workspace files folder or absolute. Defaults to the workspace files folder.'),
	task: z.string().trim().min(1).optional().describe('start: the full instruction for the coding agent.'),
	review: z.boolean().optional().describe('start: true lets the coding agent read but not change anything.'),
	effort: z
		.enum(CODING_THINKING_LEVELS)
		.optional()
		.describe("start: how long the coding agent thinks. Defaults to the agent's effort in Settings > Coding."),
	session: z.string().optional().describe('status/send/stop/log/delete: the session id.'),
	sessionIds: z
		.array(z.string())
		.min(1)
		.max(6)
		.optional()
		.describe('status: several session ids to read together. With wait: true the call returns when every one has ended or needs the user (at most 8.5 minutes in all), with all their results. stop: several sessions to stop together.'),
	text: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe('send: a correction for a running session, or the next instruction for an idle one.'),
	wait: z
		.boolean()
		.optional()
		.describe('start/status/send: true waits until the turn ends or needs the user (at most 8.5 minutes). Default false: return at once.'),
});

function chat(): string {
	const scope = executionScope.getStore();
	if (!scope) throw new Error('agent: requires an owning chat.');
	return scope.sessionId;
}

function folderOf(folder: string | undefined): string {
	return resolveUserPath(folder ?? '.', currentWorkspace().files);
}

export function agentTool(sessions: CodingSessions): Tool {
	return tool({
		id: 'agent',
		category: 'delegation',
		name: 'Agent',
		description:
			"Hand work to an external agent, such as a coding agent, that runs in the background in a project folder. Use a coding agent for multi-file or multi-step changes in a code repository, for running and fixing tests or builds, or when the user names an agent; keep small edits, single-file changes and reading code on your own file tools. You orchestrate these agents: split a job into independent tasks and start one session per task, and since an agent sees nothing of this chat, each task must carry everything it needs. action agents lists the installed agents, each with a name (such as openai or factory), a type (such as coding), a title and how many sessions it is running: give independent tasks to the less busy ones. action models lists the models of an agent; pass a model id to start to use one. action start begins a session from name and type (without them the default coding agent starts) and returns at once with a session id: tell the user the session is running and carry on. Use wait: true only for short jobs whose result you need in this reply. For a review or a second opinion on code, a diff or a design, start with review: true: the agent reads and changes nothing, its turn stops after 30 minutes, and two reviews can run in one folder at once, so the same task can go to two agents to compare; its answer is another opinion, not a verification. A folder and its git repository take one changing session at a time: a further one gets status queued (waitsFor names the session ahead of it) and starts by itself when the folder frees, so tasks for one repository run in order and tasks for separate repositories run side by side. Each session reports when it ends. action status checks a session; never poll it in a loop. To collect several sessions started in this turn, pass their ids as sessionIds with wait: true, and one call returns every result. action send steers a running session, which takes the correction in its current turn, or starts the next turn of an idle one. action stop ends the current turn or takes a queued session out of the queue (several at once with sessionIds); the session can continue with send. action log shows the session's latest messages, commands and outputs. action delete removes a session that is not running, with its log. Sessions belong to the workspace, not the chat: action sessions lists every coding session in this workspace, including ones started from other or deleted chats, and any of them can be continued here. Status waiting means the agent waits for the user to allow a command or change from the Activity button in the top bar: tell the user. lastEventAt is when a session last did anything; a running one that has been quiet for long may be stuck, so tell the user. Results list changed files, declined requests and questions: report them to the user and pass answers to questions with send. usage in a result is the agent's own count of the session's tokens so far, with its own cost estimate in US dollars when it gives one; the agent's provider bills it to the user's account there, outside Kucedr's costs, so never present it as a Kucedr cost or work out an amount yourself.",
		timeoutMs: 540_000,
		inputSchema,
		access: (input) => {
			const host = sessions.fullAccess(currentWorkspace().id, input) ? { host: true } : {};
			if (input.action === 'send' && input.session) return host;
			if (input.action !== 'start') return {};
			const folder = folderOf(input.folder);
			return input.review ? { read: [folder] } : { read: [folder], write: [folder], exec: [folder], ...host };
		},
		execute: async (input, signal) => {
			const chatId = chat();
			const workspaceId = currentWorkspace().id;
			const session = (): string => {
				if (!input.session) throw new Error(`agent ${input.action}: session is required.`);
				return input.session;
			};
			const wait = async <T>(summary: T & { session: string }) => {
				if (!input.wait) return summary;
				return sessions.status(chatId, workspaceId, summary.session, true, signal);
			};
			switch (input.action) {
				case 'agents':
					return sessions.agents();
				case 'models':
					return sessions.models(input.name);
				case 'sessions':
					return sessions.list(workspaceId);
				case 'start':
					if (!input.task) throw new Error('agent start: task is required.');
					return wait(
						await sessions.start(chatId, {
							name: input.name,
							type: input.type,
							folder: folderOf(input.folder),
							task: input.task,
							review: input.review,
							model: input.model,
							effort: input.effort,
							workspaceId,
						})
					);
				case 'status':
					if (input.sessionIds)
						return Promise.all(
							input.sessionIds.map((id) => sessions.status(chatId, workspaceId, id, input.wait === true, signal))
						);
					return sessions.status(chatId, workspaceId, session(), input.wait === true, signal);
				case 'send':
					if (!input.text) throw new Error('agent send: text is required.');
					return wait(await sessions.send(chatId, workspaceId, session(), input.text));
				case 'stop':
					if (input.sessionIds) return Promise.all(input.sessionIds.map((id) => sessions.stop(workspaceId, id)));
					return sessions.stop(workspaceId, session());
				case 'log':
					return sessions.history(workspaceId, session());
				case 'delete':
					await sessions.delete(workspaceId, session());
					return { session: session(), deleted: true };
			}
		},
	});
}
