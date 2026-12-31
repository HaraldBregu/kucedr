import type { MemoryRoute, MemoryService } from '../../shared/memory_types';
import type { CodingSessions } from '../coding/background';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
	clearMessages as clearSessionMessages,
	deleteSession as deleteStoredSession,
	createSessionState,
	init,
	loadMessages,
	persist,
	renameSession as renameStoredSession,
	pinSession as pinStoredSession,
	moveSession as moveStoredSession,
	categorizeSession as categorizeStoredSession,
	archiveSession as archiveStoredSession,
	resolveSessionId,
	resolveStoredSessionId,
	tryAppendRun,
	updateUserMessageBySessionId,
	rateMessageBySessionId,
	type SessionResult,
	type SessionCategory,
	type SessionState,
} from './session';
import { SessionCoordinator } from './session/coordinator';
import { sessionWorkspace } from './session/session_session_workspace';
import { isAnonymous } from './session/session_is_anonymous';
import { releaseSession } from './session/release';
import { lastModel } from './session/last_model';
import { pendingModels } from './session/session_pending_models';
import { sessionModel } from './session/session_session_model';
import { sessionStarter } from './session/session_starter';
import { storeTitle } from './session/session_store_title';
import { setSessionModel } from './session/session_set_session_model';
import { sessionType } from './session/session_session_type';
import { toHistoryMessages } from './session/session_to_history_messages';
import type { HeldMemory } from './runner/run_held_memory';
import { stream } from './runner/run_stream';
import { modelUnavailable } from './runner/unavailable';
import type { RunParts } from './runner/parts';
import { runtimeEventToAgentEvents } from './runner/run_agent_events';
import { normalizeStopReason } from './runner/run_stop_reason';
import { rejectPendingToolPermissions } from './permissions';
import { interruptPendingUserInput } from './user_input/user_input_pending';
import { parseSkillCommand } from './skills';
import type { Config, RunSignal, RuntimeEvent, RuntimeInput } from './types';
import type {
	AgentCompactSessionResult,
	AgentFollowUp,
	AgentHistoryMessage,
	AgentPromptInputCapabilities,
	AgentResponseEvent,
	AgentRunOptions,
	AgentSessionSnapshot,
	AgentSessionSummary,
	ModelReasoningEffort,
} from '../../shared/agent_types';
import type { AgentToolProfileId } from '../../shared/agent_tools';
import type { ChatHarness, ChatModel } from '../../shared/coding_types';
import { AgentChannels } from '../../shared/ipc_channels_definitions';
import { formatReplyMessage } from '../../shared/reply';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { toError } from '../ipc/core/error';
import { said } from '../memory/said';
import { AgentRunScheduler, type AgentRunPriority } from './agent_scheduler';
import { KeyedLimiter } from './limiter';
import { KeyedMutex } from './mutex';
import type { ExecSandbox } from './sandbox';
import {
	admitRun,
	beginRun,
	cancelRun,
	completeRun,
	createRunRegistry,
	type AgentRunOutcome,
	type AgentRunRecord,
} from './state';
import { getResolvedProvider } from '../settings_store';
import { getModelId, getProviderId } from './agent_store';
import { getAgentProfileModel } from './agent_profiles';
import { chatRoute } from './chat_route';
import type { ExecutionBudget } from './execution/budget';
import { preflightPromptAttachments, resolvePromptInputCapabilities } from './attachments';
import { compactConversation } from './compaction/compact';
import type { FileHistory } from './history/types';
import { registry } from './tools/core/process';
import { channelSession } from '../channels/session';
import { forgetEvents } from '../events/forget';
import { forgetRuns } from '../runs';
import { moveRuns } from '../runs/move';
import { awakeTimeout } from '../shared/timeout';
import { currentWorkspace } from '../workspaces/current';
import { resolveWorkspace } from '../workspaces/resolve';
import { treeWorkspace } from '../git/place';
import { runFolders } from '../git/work';
import { workspaceScope } from '../workspaces/scope';
import { sendToWorkspace } from '../workspaces/send';
import type { Workspace } from '../workspaces/types';
import { scrub } from '../shield/scrub';
import { phrase } from '../phrase';


const RUN_PRIORITIES: Record<SessionCategory, AgentRunPriority> = {
	main: 'high',
	task: 'low',
	subagent: 'low',
	voice: 'normal',
};

const AGENT_CATEGORIES: Record<string, SessionCategory> = {
	main: 'main',
	tasks: 'task',
};

const MAXIMUM_HISTORIES = 10;

const AGENT_TOOL_PROFILES: Record<string, AgentToolProfileId> = {
	main: 'chat',
	tasks: 'tasks',
};

type AgentSendBaseOptions = Omit<AgentRunOptions, 'toolsAllow'> & {
	streaming?: boolean;
	modelId?: string;
	windowId?: number;
	streamEvent?: (event: AgentResponseEvent) => void;
	internal?: string;
	// When the user wrote the message, in a chat that came from a channel; a run nothing of theirs started has none.
	writtenAt?: number;
	// A message someone sent from a chat app started it, a forwarded one too.
	phone?: boolean;
	budget?: ExecutionBudget;
	// A background task's own picks: the skills it may load and the MCP tools it may use.
	picks?: Pick<RunParts, 'skills' | 'mcp'>;
	// The coding agent a background task runs on in place of a model.
	harness?: ChatHarness;
};

export type AgentSendOptions =
	| (AgentSendBaseOptions & { type: 'default'; toolsAllow?: string[] })
	| (AgentSendBaseOptions & { type: 'background'; toolsAllow?: string[] });

export type RunOptions = AgentSendOptions & { legacySessionId?: string; pickModel?: boolean };

// What an agent makes of a run once its turn comes.
export interface RunPlan {
	readonly input: RuntimeInput;
	readonly memory?: MemoryService;
	readonly budget?: ExecutionBudget;
	readonly parts?: RunParts;
	// The run's events in place of the run loop's, for a chat no model of the app answers in.
	readonly events?: (session: SessionState, signal: AbortSignal) => AsyncGenerator<RuntimeEvent>;
	// The run has no time limit; it is stopped from the chat or from Activity.
	readonly unlimited?: boolean;
	// What is done once the chat is open.
	readonly opened?: () => void;
	// What the agent remembers of the run; nothing of an anonymous chat is.
	readonly keep?: (session: SessionState, reply: string) => Promise<void>;
}

// The runs of an agent and the chats it answers in: each run's turn in the queue, its events, its stop and what is added to it,
// and what the user does to a chat, which waits for the run in it. The main agent and the bots' harness each have their own, so
// neither takes the other's turns; the locks on files and on chats are one for both, since both write the same ones.
export abstract class Chats<T extends RunOptions = RunOptions> {
	protected readonly runs = createRunRegistry<T>();
	protected readonly scheduler: AgentRunScheduler;
	private readonly providerLimiter = new KeyedLimiter(9);
	private readonly subagentLimiter = new KeyedLimiter(9);
	// ponytail: kept in memory per chat, so undo history is lost on restart; persist it if that matters
	private readonly histories = new Map<string, FileHistory>();
	private readonly compactionFailed = new Set<string>();
	private readonly heldMemory = new Map<string, HeldMemory>();
	onRun?: (signal: RunSignal) => void;
	onActivity?: () => void;

	constructor(
		readonly sandbox: ExecSandbox,
		protected readonly memories?: (workspace: Workspace, lead?: Workspace) => MemoryService,
		protected readonly coding?: CodingSessions,
		readonly resources = new KeyedMutex(),
		readonly sessions = new SessionCoordinator(),
		// How many of its runs go on at once.
		concurrency = 3
	) {
		this.scheduler = new AgentRunScheduler(concurrency);
		this.scheduler.rests = (session) =>
			[...this.runs.values()].some((run) => run.waiting !== undefined && run.request.sessionId === session) ||
			coding?.activity().approvals.some((approval) => approval.session === session) === true;
		coding?.waits.add(() => this.scheduler.pump());
	}

	get config(): Config {
		const workspace = currentWorkspace();
		return { location: path.resolve(workspace.files), workspace };
	}

	get memory(): MemoryService | undefined {
		return this.memories?.(currentWorkspace());
	}

	protected memoryOf(_sessionId: string): MemoryService | undefined {
		return this.memory;
	}

	// The folder a chat works in in place of the workspace files.
	protected folder(_sessionId: string): string | undefined {
		return undefined;
	}

	// The model a chat runs on when none was picked in it.
	protected model(_sessionId: string): MemoryRoute | undefined {
		return undefined;
	}

	// The coding agent that answers in a chat in place of a model.
	protected harness(_sessionId: string): ChatHarness | undefined {
		return undefined;
	}

	// Whether a coding agent answers in a chat. Its turns have no time limit, so they have places of their own in the queue.
	protected coded(sessionId: string): boolean {
		return this.harness(sessionId) !== undefined;
	}

	// The runs at work and those that start once there is a place for them.
	private get due(): AgentRunRecord<T>[] {
		return [...this.runs.values()];
	}

	// What a chat waits on the user for beside its own runs and approvals.
	protected asked(_sessionId: string): string | undefined {
		return undefined;
	}

	protected abstract plan(record: AgentRunRecord<T>): RunPlan;

	async send(message: string, agentId: string, options: T): Promise<string> {
		return (await this.dispatch(message, agentId, options)).text;
	}

	protected async dispatch(message: string, agentId: string, options: T): Promise<AgentRunOutcome> {
		const normalizedAgentId = agentId.trim();
		const category = AGENT_CATEGORIES[normalizedAgentId] ?? 'main';
		const workspace = currentWorkspace();
		if (workspace.id !== DEFAULT_WORKSPACE && !existsSync(workspace.files))
			throw new Error(phrase('workspaceFolderMissing'));
		const sessionId = resolveSessionId(
			options.sessionId,
			workspace.sessions,
			category,
			workspace.id
		);
		const tree = category === 'main' ? treeWorkspace(sessionId) : undefined;
		const folder = category === 'main' && !tree ? this.folder(sessionId) : undefined;
		const runId = options.runId ?? randomUUID();
		const profile = AGENT_TOOL_PROFILES[normalizedAgentId] ?? 'chat';
		const chosen = category === 'main' ? this.getSessionModel(sessionId) : undefined;
		const route = category === 'main' ? this.route(sessionId, chosen) : undefined;
		const profileModel =
			profile === 'chat'
				? { providerId: route?.providerId ?? getProviderId(), modelId: route?.modelId ?? getModelId() }
				: getAgentProfileModel(profile, 'textToText');
		const pinnedProviderId =
			options.providerId?.trim() || profileModel.providerId || getProviderId();
		const pinnedModelId =
			(options.model ?? options.modelId)?.trim() || profileModel.modelId || getModelId();
		const commandOptions: T = {
			...options,
			sessionId,
			...(pinnedProviderId ? { providerId: pinnedProviderId } : {}),
			...(pinnedModelId ? { model: pinnedModelId, modelId: pinnedModelId } : {}),
			...(options.sessionId && options.sessionId !== sessionId
				? { legacySessionId: options.sessionId }
				: {}),
		};
		const record = admitRun(this.runs, {
			id: runId,
			agentId: normalizedAgentId,
			sessionId,
			category,
			message,
			options: commandOptions,
			queuedAt: Date.now(),
			workspaceId: workspace.id,
			...(options.windowId === undefined ? {} : { windowId: options.windowId }),
		});
		// A new chat keeps what it started on, the coding agent that answers in it included, and that one also where no model is set up.
		const harness = category === 'main' && !options.providerId?.trim() ? this.harness(sessionId) : undefined;
		if (category === 'main' && ((pinnedProviderId && pinnedModelId) || harness) && (options.providerId?.trim() || (options.pickModel && !chosen && !channelSession(sessionId)))) {
			const model = { providerId: pinnedProviderId ?? '', modelId: pinnedModelId ?? '', ...(harness ? { harness } : {}) };
			try {
				if (!setSessionModel(sessionId, workspace.sessions, model)) pendingModels.set(sessionId, model);
			} catch {
				// The run goes on with the picked model; only the chat's saved choice is missing.
			}
		}
		runFolders.set(runId, tree?.files ?? folder ?? workspace.files);
		const run = { sessionId, category, windowId: options.windowId, workspaceId: workspace.id };
		this.onRun?.({ ...run, phase: 'started' });
		this.onActivity?.();
		const scheduled = this.scheduler.run(
			sessionId,
			() => workspaceScope.run(tree ?? (folder ? { ...workspace, files: folder } : workspace), () => this.process(record)),
			{ priority: RUN_PRIORITIES[category], signal: record.controller.signal, coding: category === 'main' ? this.coded(sessionId) : options.harness !== undefined }
		);
		const completion = scheduled.catch((error): AgentRunOutcome => {
			if (record.lifecycle.status === 'cancelling' && !record.lifecycle.session) {
				return { text: '', stopReason: 'cancelled' };
			}
			throw error;
		});
		record.completion = completion;
		const cleanup = () => {
			completeRun(this.runs, record);
			runFolders.delete(runId);
			this.onActivity?.();
		};
		void completion.then(cleanup, cleanup);
		void completion.then(
			({ stopReason, text }) => this.onRun?.({ ...run, phase: 'finished', stopReason, text: record.silent ? '' : text }),
			() => this.onRun?.({ ...run, phase: 'finished', stopReason: 'error', text: '' })
		);
		return completion;
	}

	// What a run starts with whichever agent makes it.
	protected input(
		{ request, followUps }: AgentRunRecord<T>,
		own: {
			readonly effort?: AgentRunOptions['effort'];
			readonly capabilities?: AgentPromptInputCapabilities | null;
			readonly toolsAllow?: string[];
			readonly toolsDeny?: string[];
			// The chat keeps a message with attachments at once, not when a model has taken it.
			readonly persist?: boolean;
			// What the run is told in place of the internal text it was sent with.
			readonly internal?: string;
		}
	): RuntimeInput {
		const { options } = request;
		const { providerId } = options;
		const modelId = options.model ?? options.modelId;
		const skill = parseSkillCommand(request.message);
		const { effort, toolsAllow, toolsDeny, internal = options.internal, capabilities = resolvePromptInputCapabilities(providerId, modelId) } = own;
		const files = options.files?.length
			? capabilities
				? preflightPromptAttachments(options.files, capabilities)
				: (() => {
						throw new Error(phrase('attachmentsNeedModel'));
					})()
			: [];
		return {
			type: options.type,
			...(toolsAllow === undefined ? {} : { toolsAllow }),
			runId: request.id,
			task: 'chat',
			message: formatReplyMessage(skill.message, options.replyTo),
			scope: {
				ownerId: `${request.category === 'main' ? 'interactive' : request.agentId}:${request.sessionId}`,
				source:
					request.category === 'main'
						? 'interactive'
						: request.category === 'task'
							? 'task'
							: 'child',
				sessionId: request.sessionId,
				runId: request.id,
			},
			agentId: request.agentId,
			toolProfile: AGENT_TOOL_PROFILES[request.agentId] ?? 'chat',
			contextMode:
				options.contextMode ??
				(options.lightContext === true || request.category !== 'main' ? 'minimal' : 'workspace'),
			...(effort ? { effort } : {}),
			...(toolsDeny?.length ? { toolsDeny } : {}),
			...(files.length ? { files } : {}),
			...(internal
				? {
						messages: [
							{ role: 'system' as const, content: internal, createdAtMs: Date.now() },
						],
					}
				: {}),
			...(capabilities ? { promptCapabilities: capabilities } : {}),
			...(files.length && !own.persist ? { deferPersist: true } : {}),
			...(options.sessionId ? { sessionId: options.sessionId } : {}),
			...(options.legacySessionId ? { legacySessionId: options.legacySessionId } : {}),
			...(providerId ? { providerId } : {}),
			...(modelId ? { model: modelId } : {}),
			...(options.windowId === undefined || options.streamEvent === undefined
				? {}
				: { approvalWindowId: options.windowId }),
			...(skill.explicitSkill ? { explicitSkill: skill.explicitSkill } : {}),
			...(skill.unloadSkill ? { unloadSkill: skill.unloadSkill } : {}),
			...(request.category === 'main' ? { followUps: () => followUps.splice(0) } : {}),
		};
	}

	private async process(record: AgentRunRecord<T>): Promise<AgentRunOutcome> {
		const { request, controller } = record;
		const { options } = request;
		const session = createSessionState();
		if (!beginRun(record, session)) return { text: '', stopReason: 'cancelled' };
		if (request.category === 'main') {
			const history = this.histories.get(request.sessionId) ?? session.runContext.fileHistory;
			session.runContext.fileHistory = history;
			this.histories.delete(request.sessionId);
			this.histories.set(request.sessionId, history);
			if (this.histories.size > MAXIMUM_HISTORIES) this.histories.delete([...this.histories.keys()][0]);
		}

		let response = '';
		let result: SessionResult | undefined;
		let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
		let plan: RunPlan | undefined;
		let failed: string | undefined;
		try {
			if (controller.signal.aborted) return { text: '', stopReason: 'cancelled' };
			plan = this.plan(record);
			const { input, memory, budget, parts, unlimited, events: own } = plan;
			if (
				!own &&
				request.category === 'main' &&
				request.windowId !== undefined &&
				!(input.model && getResolvedProvider(input.providerId))
			)
				throw modelUnavailable(input.providerId, input.model);
			init(
				session,
				this.config,
				options.reuseLastUserMessage
					? { ...input, message: '' }
					: options.draft
						? { ...input, deferPersist: true }
						: input,
				request.category,
				this.sessions
			);
			plan.opened?.();
			tryAppendRun(session, {
				type: 'run_queue_metrics',
				queueDelayMs: Date.now() - request.queuedAt,
			});

			const timeoutController = new AbortController();
			const startTimeout = (): void => {
				clearTimeout(timeoutTimer);
				if (unlimited) return;
				timeoutTimer = awakeTimeout(
					() => timeoutController.abort(new DOMException(phrase('chatRunTimedOut'), 'TimeoutError')),
					11 * 60_000
				);
			};
			startTimeout();
			const runSignal = AbortSignal.any([
				controller.signal,
				timeoutController.signal,
				...(session.lease ? [session.lease.signal] : []),
			]);
			const events = own
				? own(session, runSignal)
				: stream(this.config, session, input, runSignal, {
						streaming: options.streaming ?? true,
						...(options.modelOptions ? { modelOptions: options.modelOptions } : {}),
						resources: this.resources,
						sandbox: this.sandbox,
						...(memory ? { memory } : {}),
						coding: this.coding,
						...(parts ? { parts } : {}),
						providerLimiter: this.providerLimiter,
						subagentLimiter: this.subagentLimiter,
						alive: startTimeout,
						progress: (update) =>
							this.emit(record, { type: 'subagent_progress', ...update, agentId: request.agentId, runId: request.id }),
						compactionFailed: this.compactionFailed,
						heldMemory: this.heldMemory,
						...(budget ? { budget } : {}),
					});

			const streamingToolArgs = new Map<string, string>();
			for await (const event of events) {
				if (event.type === 'user_input_request' || event.type === 'tool_permission_request')
					clearTimeout(timeoutTimer);
				else startTimeout();
				if (event.type === 'model_call_delta') response += event.delta;
				if (event.type === 'run_finished') {
					result = event.result;
					response = event.result.text || response;
				}
				if (event.type === 'run_started' && !input.deferPersist && session.pendingMessages) persist(session);

				for (const responseEvent of runtimeEventToAgentEvents(
					event,
					request.agentId,
					request.id,
					streamingToolArgs
				)) {
					this.emit(
						record,
						responseEvent.type === 'run_finished' && responseEvent.stopReason === 'error' && session.pendingMessages
							? { ...responseEvent, unsaved: true }
							: responseEvent
					);
				}
			}
			return {
				text: response,
				stopReason: result
					? normalizeStopReason(result.stopReason)
					: controller.signal.aborted
						? 'cancelled'
						: 'end_turn',
				...(result ? { result } : {}),
			};
		} catch (error) {
			if (controller.signal.aborted) {
				return { text: response, stopReason: 'cancelled', ...(result ? { result } : {}) };
			}
			const cause = toError(error, phrase('requestFailed'));
			failed = cause.message;
			throw cause;
		} finally {
			clearTimeout(timeoutTimer);
			const stopReason = controller.signal.aborted ? 'cancelled' : result && normalizeStopReason(result.stopReason);
			record.ended?.(response, stopReason, failed);
			const refused = failed !== undefined && session.pendingMessages !== undefined;
			if (session.id && request.category === 'main' && !refused && !isAnonymous(session.sessionsPath, session.id))
				await plan?.keep?.(session, response).catch(() => undefined);
			try {
				if (session.pendingMessages && failed === undefined) persist(session);
				else if (session.pendingMessages) storeTitle(session.sessionsPath, session.id, session.messages);
			} finally {
				releaseSession(session);
			}
		}
	}

	private emit(record: AgentRunRecord<T>, event: AgentResponseEvent): void {
		const { responseEvents } = record;
		const last = responseEvents.at(-1);
		const stamped = { ...scrub(event), seq: (last?.seq ?? -1) + 1 };
		if (stamped.type === 'text_delta' && last?.type === 'text_delta' && last.agentId === stamped.agentId)
			responseEvents[responseEvents.length - 1] = { ...stamped, delta: last.delta + stamped.delta };
		else responseEvents.push(stamped);
		record.request.options.streamEvent?.(stamped);
		const waiting =
			event.type === 'tool_permission_request'
				? event.toolName
				: event.type === 'user_input_request'
					? event.questions[0]?.question || 'question'
					: event.type === 'run_finished' ||
						  ((event.type === 'tool_call_result' ||
								event.type === 'user_input_result' ||
								event.type === 'tool_permission_result') &&
								event.toolCallId === record.waitingCall)
						? undefined
						: record.waiting;
		if (event.type === 'tool_permission_request' || event.type === 'user_input_request')
			record.waitingCall = event.toolCallId;
		if (waiting !== record.waiting) {
			record.waiting = waiting;
			this.scheduler.pump();
			this.onActivity?.();
			sendToWorkspace(record.request.workspaceId, AgentChannels.sessionsChanged);
		}
		if (event.type === 'tool_permission_request' || event.type === 'user_input_request')
			this.onRun?.({
				sessionId: record.request.sessionId,
				category: record.request.category,
				windowId: record.request.windowId,
				workspaceId: record.request.workspaceId,
				phase: 'waiting',
				reason: event.type === 'tool_permission_request' ? 'approval' : 'question',
			});
	}

	answered(runId: string): void {
		const record = this.runs.get(runId);
		if (record?.waiting === undefined || !record.waitingCall) return;
		this.emit(record, { type: 'tool_permission_result', toolCallId: record.waitingCall, agentId: record.request.agentId, runId });
	}

	listActivity(): Record<string, { running: number; waiting: number }> {
		const activity: Record<string, { running: number; waiting: number }> = {};
		for (const record of this.due) {
			if (record.request.category !== 'main' && record.request.category !== 'task') continue;
			const entry = (activity[record.request.workspaceId] ??= { running: 0, waiting: 0 });
			if (record.waiting) entry.waiting += 1;
			else entry.running += 1;
		}
		return activity;
	}

	// Whether a run is at work; one that waits for the user does not count.
	get busy(): boolean {
		return this.due.some((run) => !run.waiting);
	}

	get unfinishedChatRuns(): number {
		return [...this.runs.values()].filter(
			({ request, lifecycle, responseEvents }) =>
				request.category === 'main' &&
				lifecycle.status !== 'cancelling' &&
				!responseEvents.some((event) => event.type === 'run_finished')
		).length;
	}

	getSessionSnapshot(sessionId: string, anywhere = false): AgentSessionSnapshot {
		const { id, sessions } = currentWorkspace();
		const delegatedBy = sessionStarter(sessions, sessionId);
		const active = this.due.find(
			(record) =>
				record.request.category === 'main' &&
				record.request.sessionId === sessionId &&
				(anywhere || record.request.workspaceId === id) &&
				!record.responseEvents.some((event) => event.type === 'run_finished')
		);
		const held = active && active.lifecycle.status !== 'queued' ? active.lifecycle.session?.pendingMessages : undefined;
		return {
			messages: [...this.getLastMessages(sessionId), ...(held ?? []).flatMap(toHistoryMessages)],
			...(delegatedBy ? { delegatedBy } : {}),
			...(active
				? {
						activeRun: {
							runId: active.request.id,
							...(active.request.options.internal ? {} : { message: formatReplyMessage(active.request.message, active.request.options.replyTo) }),
							status: active.lifecycle.status,
							events: [...active.responseEvents],
						},
					}
				: {}),
		};
	}

	compactSession(sessionId: string): Promise<AgentCompactSessionResult> {
		const config = this.config;
		const resolvedSessionId = resolveStoredSessionId(
			sessionId,
			config.workspace.sessions,
			'main',
			config.workspace.id
		);
		if (sessionType(config.workspace.sessions, resolvedSessionId) !== 'main')
			return Promise.reject(new Error(phrase('compactMainOnly')));
		// The agent keeps the conversation itself, so a summary here would only take the messages away from the reader.
		if (this.coded(resolvedSessionId)) return Promise.reject(new Error(phrase('compactCoded')));
		const model = this.keepModel(resolvedSessionId);
		return this.scheduler.run(
			resolvedSessionId,
			() =>
				workspaceScope.run(config.workspace, async () => {
					const result = await compactConversation(config, resolvedSessionId, model, this.providerLimiter);
					if (result.status === 'compacted') {
						this.compactionFailed.delete(resolvedSessionId);
						this.heldMemory.delete(resolvedSessionId);
					}
					return result;
				}),
			{ priority: 'high' }
		);
	}

	// What a chat waits on the user for, whatever asks it.
	protected needs(sessionId: string): string | undefined {
		const approval = this.coding?.activity().approvals.find((item) => item.session === sessionId);
		return (
			this.asked(sessionId) ??
			(approval && `${approval.toolName}: ${approval.summary}`) ??
			[...this.runs.values()].find((run) => run.waiting && run.request.sessionId === sessionId)?.waiting
		);
	}

	// The stored chats of a category with this agent's runs in them, latest first. fresh: what a chat that is not stored yet is
	// listed with, none when it stays out.
	protected listed(
		category: SessionCategory,
		stored: AgentSessionSummary[],
		fresh: (sessionId: string) => Partial<AgentSessionSummary> | undefined = () => ({})
	): AgentSessionSummary[] {
		const workspace = currentWorkspace();
		const byId = new Map(stored.map((session) => [session.id, session]));
		for (const record of this.runs.values()) {
			const { request, lifecycle } = record;
			if (request.category !== category || request.workspaceId !== workspace.id) continue;
			const known = byId.get(request.sessionId) ?? fresh(request.sessionId);
			if (!known) continue;
			byId.set(request.sessionId, {
				...known,
				id: request.sessionId,
				createdAtMs: known.createdAtMs ?? request.queuedAt,
				updatedAtMs: Math.max(known.updatedAtMs ?? 0, request.queuedAt),
				lastMessageAtMs: Math.max(known.lastMessageAtMs ?? 0, request.queuedAt),
				title: known.title ?? request.message.slice(0, 80),
				category,
				runStatus: lifecycle.status,
			});
		}
		return [...byId.values()]
			.map((session) => {
				const needs = this.needs(session.id);
				return needs ? { ...session, needs } : session;
			})
			.sort((left, right) => (right.lastMessageAtMs ?? right.createdAtMs) - (left.lastMessageAtMs ?? left.createdAtMs));
	}

	renameSession(sessionId: string, title: string): Promise<void> {
		const root = currentWorkspace().sessions;
		return this.scheduler.run(
			sessionId,
			async () => renameStoredSession(sessionId, root, title),
			{ priority: 'high', free: true }
		);
	}

	pinSession(sessionId: string, pinned: boolean): Promise<void> {
		const root = currentWorkspace().sessions;
		return this.scheduler.run(
			sessionId,
			async () => pinStoredSession(sessionId, root, pinned),
			{ priority: 'high', free: true }
		);
	}

	moveSession(sessionId: string, workspaceId: string): Promise<void> {
		const workspace = currentWorkspace();
		const target = resolveWorkspace(workspaceId);
		if (sessionWorkspace(workspace.sessions, sessionId) !== workspace.id)
			return Promise.reject(new Error(phrase('chatNotFound')));
		return this.scheduler.run(
			sessionId,
			async () => {
				if (workspace.case && workspace.memory !== target.memory)
					await this.memories?.(target).disregard([
						{ id: sessionId, messages: said(sessionId, workspace.sessions) },
					]);
				moveStoredSession(sessionId, workspace.sessions, target.id);
				if (workspace.memory !== target.memory)
					await this.memories?.(workspace).remove(sessionId).catch(() => undefined);
				moveRuns(sessionId, target.id);
				this.coding?.moveChat(sessionId, target.id);
				if (target.case) forgetEvents(sessionId);
			},
			{ priority: 'high', free: true }
		);
	}

	categorizeSession(sessionId: string, category: string | null): Promise<void> {
		const root = currentWorkspace().sessions;
		return this.scheduler.run(
			sessionId,
			async () => categorizeStoredSession(sessionId, root, category),
			{ priority: 'high', free: true }
		);
	}

	archiveSession(sessionId: string, archived: boolean): Promise<void> {
		const root = currentWorkspace().sessions;
		return this.scheduler.run(
			sessionId,
			async () => archiveStoredSession(sessionId, root, archived),
			{ priority: 'high', free: true }
		);
	}

	getLastMessages(sessionId: string): AgentHistoryMessage[] {
		return loadMessages(this.config, sessionId, false).flatMap(toHistoryMessages);
	}

	getPromptInputCapabilities(model?: MemoryRoute): AgentPromptInputCapabilities | null {
		const route = chatRoute(model);
		return resolvePromptInputCapabilities(route?.providerId, route?.modelId);
	}

	getSessionModel(sessionId: string): ChatModel | undefined {
		const { sessions } = currentWorkspace();
		return (
			sessionModel(sessions, sessionId) ??
			this.model(sessionId) ??
			(sessionStarter(sessions, sessionId) || channelSession(sessionId) ? undefined : lastModel(sessions, sessionId))
		);
	}

	// A chat that started on a coding agent has no model of its own, so it has the one set for it, such as its bot's.
	private route(sessionId: string, chosen: MemoryRoute | undefined): MemoryRoute | undefined {
		return chosen?.providerId && chosen.modelId ? chosen : this.model(sessionId);
	}

	shownModel(sessionId: string): (ChatModel & { effort?: ModelReasoningEffort }) | undefined {
		return this.getSessionModel(sessionId);
	}

	setSessionModel(sessionId: string, model: ChatModel): boolean {
		return setSessionModel(sessionId, currentWorkspace().sessions, model);
	}

	private keepModel(sessionId: string): MemoryRoute | undefined {
		const model = this.getSessionModel(sessionId);
		if (model && !this.model(sessionId)) setSessionModel(sessionId, currentWorkspace().sessions, model, 'lastModel');
		return model;
	}

	editUserMessage(sessionId: string, userOffsetFromEnd: number, content?: string): Promise<boolean> {
		const config = this.config;
		const resolvedSessionId = resolveStoredSessionId(
			sessionId,
			config.workspace.sessions,
			'main',
			config.workspace.id
		);
		const memory = this.memoryOf(resolvedSessionId);
		const model = this.route(resolvedSessionId, this.keepModel(resolvedSessionId));
		return this.scheduler.run(
			resolvedSessionId,
			async () => {
				const updated = updateUserMessageBySessionId(
					resolvedSessionId,
					config.workspace.sessions,
					userOffsetFromEnd,
					content,
					this.sessions
				);
				if (updated && !isAnonymous(config.workspace.sessions, resolvedSessionId))
					await memory
						?.capture(
							resolvedSessionId,
							loadMessages(config, resolvedSessionId),
							chatRoute(model)
						)
						.catch(() => undefined);
				return updated;
			},
			{ priority: 'high', free: true }
		);
	}

	rateMessage(sessionId: string, runId: string, rating: 'good' | 'bad' | null): Promise<boolean> {
		const config = this.config;
		const resolvedSessionId = resolveStoredSessionId(
			sessionId,
			config.workspace.sessions,
			'main',
			config.workspace.id
		);
		return this.scheduler.run(
			resolvedSessionId,
			async () =>
				rateMessageBySessionId(
					resolvedSessionId,
					config.workspace.sessions,
					runId,
					rating,
					this.sessions
				),
			{ priority: 'high', free: true }
		);
	}

	clearMessages(sessionId: string): Promise<void> {
		const config = this.config;
		const resolvedSessionId = resolveStoredSessionId(
			sessionId,
			config.workspace.sessions,
			'main',
			config.workspace.id
		);
		const memory = this.memoryOf(resolvedSessionId);
		this.keepModel(resolvedSessionId);
		const completions = this.cancelSession(resolvedSessionId);
		return this.scheduler.run(
			resolvedSessionId,
			async () => {
				await Promise.allSettled(completions);
				await this.coding?.remove(resolvedSessionId).catch(() => undefined);
				clearSessionMessages(createSessionState(), config, resolvedSessionId, this.sessions);
				this.histories.delete(resolvedSessionId);
				this.heldMemory.delete(resolvedSessionId);
				this.compactionFailed.delete(resolvedSessionId);
				await memory?.remove(resolvedSessionId).catch(() => undefined);
				// A command that goes on keeps its row, so it can be stopped; one that ended with the reply being cut off is out of the registry.
				forgetRuns(resolvedSessionId, (run) => run.state === 'running' && registry.get(run.id) !== undefined);
				registry.forget(resolvedSessionId);
			},
			{ priority: 'high', free: true }
		);
	}

	deleteSession(sessionId: string): Promise<void> {
		const config = this.config;
		const resolvedSessionId = resolveStoredSessionId(
			sessionId,
			config.workspace.sessions,
			'main',
			config.workspace.id
		);
		const memory = this.memoryOf(resolvedSessionId);
		const completions = this.cancelSession(resolvedSessionId);
		registry.terminate(resolvedSessionId);
		forgetRuns(resolvedSessionId);
		this.coding?.detachChat(resolvedSessionId);
		return this.scheduler.run(
			resolvedSessionId,
			async () => {
				await Promise.allSettled(completions);
				await this.coding?.remove(resolvedSessionId).catch(() => undefined);
				deleteStoredSession(createSessionState(), config, resolvedSessionId, this.sessions);
				this.histories.delete(resolvedSessionId);
				this.heldMemory.delete(resolvedSessionId);
				this.compactionFailed.delete(resolvedSessionId);
				await memory?.remove(resolvedSessionId).catch(() => undefined);
			},
			{ priority: 'high', free: true }
		);
	}

	// Whether a window may steer a run: its own, or any when no window sent it, such as one that goes on after a restart.
	private steers({ request }: AgentRunRecord<T>, windowId?: number): boolean {
		return windowId === undefined || request.windowId === undefined || request.windowId === windowId;
	}

	has(runId: string): boolean {
		return this.runs.has(runId);
	}

	cancel(runId: string, windowId?: number): boolean {
		const record = this.runs.get(runId);
		if (!record || !this.steers(record, windowId)) return false;
		const cancelled = cancelRun(record, new DOMException(phrase('runCancelled'), 'AbortError'));
		if (!cancelled) return false;
		record.followUps.length = 0;
		rejectPendingToolPermissions(runId);
		interruptPendingUserInput(runId);
		return true;
	}

	followUp(runId: string, followUp: AgentFollowUp, windowId?: number): boolean {
		const record = this.runs.get(runId);
		if (!record || !this.steers(record, windowId)) return false;
		if (record.request.category !== 'main' || record.lifecycle.status === 'cancelling')
			return false;
		if (windowId !== undefined && record.request.windowId === undefined && channelSession(record.request.sessionId)) return false;
		record.followUps.push(followUp);
		return true;
	}

	cancelFollowUp(runId: string, id: string, windowId?: number): boolean {
		const record = this.runs.get(runId);
		if (!record || !this.steers(record, windowId)) return false;
		const index = record.followUps.findIndex((followUp) => followUp.id === id);
		if (index < 0) return false;
		record.followUps.splice(index, 1);
		return true;
	}

	cancelAll(): void {
		rejectPendingToolPermissions();
		interruptPendingUserInput();
		for (const record of this.runs.values()) {
			cancelRun(record, new DOMException(phrase('appClosing'), 'AbortError'));
		}
	}

	// Whether a window has a chat at work: one it sent, or one no window sent, which it can show with a message that waits for its end.
	runsIn(windowId: number): boolean {
		return this.due.some(
			({ request }) => request.windowId === windowId || (request.windowId === undefined && request.category === 'main')
		);
	}

	cancelWindow(windowId: number): void {
		for (const record of this.runs.values()) {
			if (record.request.windowId === windowId) this.cancel(record.request.id, windowId);
		}
	}

	cancelUnattended(sessionId: string): boolean {
		let cancelled = false;
		for (const record of this.runs.values()) {
			const { id, options, windowId } = record.request;
			if (record.request.sessionId !== sessionId || windowId !== undefined) continue;
			record.silent = options.phone === true;
			cancelled = this.cancel(id) || cancelled;
		}
		return cancelled;
	}

	isBusy(agentId: string): boolean {
		return [...this.runs.values()].some((record) => record.request.agentId === agentId);
	}

	private cancelSession(sessionId: string): Promise<AgentRunOutcome>[] {
		const matching = [...this.runs.values()].filter(
			(record) => record.request.sessionId === sessionId
		);
		const completions = matching.flatMap((record) =>
			record.completion ? [record.completion] : []
		);
		for (const record of matching) this.cancel(record.request.id);
		return completions;
	}
}
