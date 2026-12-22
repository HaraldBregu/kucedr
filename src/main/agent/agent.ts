import type { MemoryService } from '../../shared/memory_types';
import type { CodingSessions } from '../coding/background';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { listSessions, type SessionCategory } from './session';
import { isAnonymous } from './session/session_is_anonymous';
import {
	allowance,
	associateSession,
	destroyTask,
	initTask,
	resolveRuntime,
	setTaskRunner,
	startTask,
} from '../tasks';
import type { AgentSessionSummary } from '../../shared/agent_types';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { channelReader } from '../channels/reader';
import { channelSession } from '../channels/session';
import { channelTools } from '../channels/tools';
import { digest } from '../events/digest';
import { emitLimited } from '../events';
import { currentWorkspace } from '../workspaces/current';
import { relocate } from '../workspaces/relocate';
import { resolveWorkspace } from '../workspaces/resolve';
import type { Workspace } from '../workspaces/types';
import { withinWorkspace } from '../workspaces/within';
import { Chats, type RunOptions, type RunPlan } from './chats';
import { ExecutionBudget } from './execution/budget';
import type { ExecSandbox } from './sandbox';
import { lastReply } from './session/last_reply';
import { spent } from './session/spent';
import type { Staff } from './staff';
import type { AgentRunRecord } from './state';
import { IDENTITY_FILE, SOUL_FILE, USER_FILE, workspacePath } from './system';
import { registry } from './tools/core/process';
import { pluginTool } from './tools/plugins/plugin';

export type { AgentSendOptions } from './chats';

// The main agent: its chats, those that come from a channel, and the app's scheduled tasks. The bots have a harness of their own.
export class Agent extends Chats {
	private isStarted = false;
	// The bots it leads; set at startup.
	staff?: Staff;

	constructor(sandbox: ExecSandbox, memories?: (workspace: Workspace) => MemoryService, coding?: CodingSessions) {
		super(sandbox, memories, coding);
		const workspace = resolveWorkspace(DEFAULT_WORKSPACE);
		workspacePath({ location: workspace.files, workspace });
	}

	start(logger: {
		info(scope: string, message: string, data?: unknown): void;
		error(scope: string, message: string, error?: unknown): void;
	}): void {
		if (this.isStarted) return;
		this.isStarted = true;
		setTaskRunner(async (schedule, signal, options) => {
			const runtime = resolveRuntime(schedule);
			const sessionId = randomUUID();
			const runId = randomUUID();
			const workspaceId = schedule.workspaceId ?? DEFAULT_WORKSPACE;
			const ceiling = schedule.ceilings?.runTokens;
			const monthly = schedule.ceilings?.monthMicros !== undefined;
			const budget =
				ceiling === undefined && !monthly
					? undefined
					: new ExecutionBudget({
							...(ceiling === undefined ? {} : { tokens: ceiling }),
							...(monthly ? { micros: () => allowance(schedule) } : {}),
						});
			let failure: string | undefined;
			let cancelled = false;
			let calls = 0;
			let steps = 0;
			associateSession(schedule.id, sessionId);
			signal.addEventListener('abort', () => this.cancel(runId), { once: true });
			await withinWorkspace(workspaceId, () =>
				relocate(options?.files, () => this.dispatch(schedule.prompt, 'tasks', {
					type: 'background',
					sessionId,
					runId,
					...(schedule.toolsAllow ? { toolsAllow: schedule.toolsAllow } : {}),
					...(budget ? { budget } : {}),
					streamEvent: (event) => {
						if (event.type === 'model_usage') calls += 1;
						if (event.type === 'tool_call_start') emitLimited('task.progress', `task/${schedule.id}`, { step: (steps += 1) });
						if (event.type === 'run_state' && event.state === 'error') failure = event.label;
						if (event.type === 'run_finished' && event.stopReason === 'timeout')
							failure = 'The run timed out.';
						if (event.type === 'run_finished' && event.stopReason === 'error')
							failure ??= 'The run failed.';
					},
					streaming: false,
					contextMode: 'minimal',
					...(runtime
						? {
								providerId: runtime.providerId,
								modelId: runtime.modelId,
								modelOptions: runtime.options,
							}
						: {}),
				}))
			).then(
				({ stopReason }) => {
					cancelled = stopReason === 'cancelled';
				},
				(error: unknown) => {
					failure = error instanceof Error ? error.message : String(error);
				}
			);
			const stopped = budget?.monthStopped
				? ('month' as const)
				: budget !== undefined &&
					  ceiling !== undefined &&
					  (budget.exhausted ||
							budget.usage.inputTokens + budget.usage.outputTokens + budget.estimatedTokens >=
								ceiling)
					? ('tokens' as const)
					: undefined;
			if (stopped === 'month') failure = 'The run stopped at its monthly cost ceiling.';
			if (stopped === 'tokens') failure = `The run stopped at its ceiling of ${ceiling} tokens.`;
			const usage = await spent(resolveWorkspace(workspaceId).sessions, sessionId, calls);
			const report = schedule.originChatId
				? lastReply(resolveWorkspace(workspaceId).sessions, sessionId)
				: '';
			return {
				...(cancelled ? { cancelled } : failure ? { error: failure } : {}),
				...(report ? { report } : {}),
				...(stopped ? { stopped } : {}),
				...(usage ? { usage } : {}),
			};
		});
		try {
			initTask();
		} catch (error) {
			logger.error('Task', 'Failed to initialize persistent tasks', error);
			return;
		}
		void startTask().catch((error) => {
			logger.error('Task', 'Failed to start persistent tasks scheduler', error);
		});
	}

	destroy(): void {
		this.cancelAll();
		setTaskRunner(undefined);
		destroyTask();
		registry.terminate();
		void this.sandbox.reset();
	}

	protected plan(record: AgentRunRecord<RunOptions>): RunPlan {
		const { category, sessionId, options, queuedAt } = record.request;
		const memory = this.memory;
		const main = category === 'main';
		// A chat that came from a channel, run with nobody at a window: the channels' own tools, and nothing asked when a linked
		// sender's message started the run. A report that woke the chat is not the user's word: what needs an approval is refused.
		const channel =
			main && options.windowId === undefined && currentWorkspace().id === DEFAULT_WORKSPACE
				? channelSession(sessionId)
				: undefined;
		const sender = !options.internal && channel !== undefined && channelReader(sessionId) !== undefined;
		const input = this.input(record, {
			effort: options.effort,
			toolsDeny: options.toolsDeny,
			toolsAllow: channel ? channelTools() : options.toolsAllow,
		});
		const { providerId, model } = input;
		const route = providerId && model ? { providerId, modelId: model } : undefined;
		return {
			input,
			...(memory ? { memory } : {}),
			...(options.budget ? { budget: options.budget } : {}),
			...(main
				? {
						parts: {
							own: (on) => [
								pluginTool,
								...(this.staff && on('bot')
									? [this.staff.tool(sessionId, sender || (options.windowId !== undefined && !options.internal), queuedAt)]
									: []),
							],
							profile: [IDENTITY_FILE, SOUL_FILE, USER_FILE],
							// What the bots are at holds words of other chats, so an anonymous one is not told.
							note: (on) =>
								[digest(sessionId, currentWorkspace().id), on('bot') && !isAnonymous(currentWorkspace().sessions, sessionId) ? this.staff?.note() : ''].filter(Boolean).join('\n\n'),
							...(sender ? { unattended: true, security: { granted: true } } : {}),
						},
					}
				: {}),
			// After /new the conversation goes on in another chat; what bots still do for the one before it is told there.
			...(sender ? { opened: () => this.staff?.moved((from) => isDeepStrictEqual(channelSession(from), channel), sessionId) } : {}),
			...(memory ? { keep: ({ id, messages }) => memory.capture(id, messages, route, false) } : {}),
		};
	}

	protected override asked(sessionId: string): string | undefined {
		return this.staff?.asked(sessionId);
	}

	// The chats of no bot. all: of every category, with the background chats of bots that were deleted since.
	listSessions(category: SessionCategory | 'all' = 'main'): AgentSessionSummary[] {
		if (category === 'all')
			return (['main', 'task', 'subagent', 'voice'] as const)
				.flatMap((sessionCategory) => this.ownChats(sessionCategory))
				.sort((left, right) => right.createdAtMs - left.createdAtMs);
		return this.ownChats(category).filter((session) => category !== 'main' || !session.delegatedBy);
	}

	private ownChats(category: SessionCategory): AgentSessionSummary[] {
		const { id, sessions } = currentWorkspace();
		return this.listed(category, listSessions(sessions, category, id, null, this.staff?.ids()));
	}
}
