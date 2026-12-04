import { z } from 'zod';
import { executionScope } from '../../execution/scope';
import { tool } from '../tool';
import type { Tool } from '../../types';
import type { CodingSessions } from '../../../coding/background';
import { resolveUserPath } from '../../../shared/user_path';
import { currentWorkspace } from '../../../workspaces/current';

const inputSchema = z.object({
	action: z
		.enum(['harnesses', 'start', 'status', 'send', 'stop', 'sessions'])
		.describe('harnesses|start|status|send|stop|sessions'),
	harness: z.string().optional().describe('start: harness id from `harnesses`. Defaults to the default harness.'),
	folder: z
		.string()
		.optional()
		.describe('start: project folder, relative to the workspace files folder or absolute. Defaults to the workspace files folder.'),
	task: z.string().trim().min(1).optional().describe('start: the full instruction for the coding agent.'),
	review: z.boolean().optional().describe('start: true lets the coding agent read but not change anything.'),
	session: z.string().optional().describe('status/send/stop: the session id.'),
	text: z.string().trim().min(1).optional().describe('send: the next instruction for an idle session.'),
	wait: z
		.boolean()
		.optional()
		.describe('start/status/send: true waits until the turn ends or needs the user (at most 8.5 minutes). Default false: return at once.'),
});

function chat(): string {
	const scope = executionScope.getStore();
	if (!scope) throw new Error('coding: requires an owning chat.');
	return scope.sessionId;
}

function folderOf(folder: string | undefined): string {
	return resolveUserPath(folder ?? '.', currentWorkspace().files);
}

export function codingTool(sessions: CodingSessions): Tool {
	return tool({
		id: 'coding',
		category: 'delegation',
		name: 'Coding agent',
		description:
			'Hand coding work to an external coding agent (a harness such as Codex) that runs in the background in a project folder. ' +
			'Use it for multi-file or multi-step changes in a code repository, or running and fixing tests or builds, or when the user names a coding agent. ' +
			'Keep small edits, single-file changes and reading code on your own file tools. ' +
			'start returns at once with a session id: tell the user the session is running and carry on. Use wait: true only for short jobs whose result you need in this reply. ' +
			'Check with status (never poll it in a loop), continue an idle session with send, end it with stop. ' +
			'Status waiting means the coding agent is waiting for the user to allow a command or change on the Activity page: tell the user. ' +
			'Results list changed files, declined requests and questions: report those to the user, and pass their answers to questions with send.',
		timeoutMs: 540_000,
		inputSchema,
		access: (input) => {
			if (input.action !== 'start') return {};
			const folder = folderOf(input.folder);
			return input.review ? { read: [folder] } : { read: [folder], write: [folder], exec: [folder] };
		},
		execute: async (input, signal) => {
			const chatId = chat();
			const session = (): string => {
				if (!input.session) throw new Error(`coding ${input.action}: session is required.`);
				return input.session;
			};
			const wait = async <T>(summary: T & { session: string }) => {
				if (!input.wait) return summary;
				return sessions.status(chatId, summary.session, true, signal);
			};
			switch (input.action) {
				case 'harnesses':
					return sessions.harnesses();
				case 'sessions':
					return sessions.list(chatId);
				case 'start':
					if (!input.task) throw new Error('coding start: task is required.');
					return wait(
						await sessions.start(chatId, {
							harness: input.harness,
							folder: folderOf(input.folder),
							task: input.task,
							review: input.review,
							workspaceId: currentWorkspace().id,
						})
					);
				case 'status':
					return sessions.status(chatId, session(), input.wait === true, signal);
				case 'send':
					if (!input.text) throw new Error('coding send: text is required.');
					return wait(await sessions.send(chatId, session(), input.text));
				case 'stop':
					return sessions.stop(chatId, session());
			}
		},
	});
}
