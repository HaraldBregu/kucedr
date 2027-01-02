import type { MemoryRoute, MemoryService } from '../../shared/memory_types';
import type { CodingSessions } from '../coding/background';
import { randomUUID } from 'node:crypto';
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
import { chains } from '../tasks/tasks_module_state';
import type { AgentSessionSnapshot, AgentSessionSummary } from '../../shared/agent_types';
import type { ChatHarness } from '../../shared/coding_types';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { channelNote } from '../channels/note';
import { channelPicks } from '../channels/picks';
import { channelRecord } from '../channels/record';
import { channelReader } from '../channels/reader';
import { channelReport } from '../channels/report';
import { channelSession } from '../channels/session';
import { digest } from '../events/digest';
import { emitLimited } from '../events';
import { currentWorkspace } from '../workspaces/current';
import { readWorkspaces } from '../workspaces/read';
import { relocate } from '../workspaces/relocate';
import { resolveWorkspace } from '../workspaces/resolve';
import type { Workspace } from '../workspaces/types';
import { withinWorkspace } from '../workspaces/within';
import { deniedTools } from '../tasks/tasks_denied';
import { runFolder } from '../tasks/tasks_run_folder';
import { getHarness, getModelId, getProviderId, getSubagentModel, setHarness } from './agent_store';
import { harnessPromptCapabilities } from './attachments/harness';
import { Chats, type RunOptions, type RunPlan } from './chats';
import { codedRun } from './coded';
import { ExecutionBudget } from './execution/budget';
import type { ExecSandbox } from './sandbox';
import { lastReply } from './session/last_reply';
import { spent } from './session/spent';
import type { Staff } from './staff';
import type { AgentRunRecord } from './state';
import { IDENTITY_FILE, SOUL_FILE, USER_FILE, workspacePath } from './system';
import { registry } from './tools/core/process';
import type { RuntimeInput, Tool } from './types';
import { pluginTool } from './tools/plugins/plugin';
import { channelsTool } from './tools/system/channels';
import { workspaceTool } from './tools/system/workspace';
import { phrase } from '../phrase';

export type { AgentSendOptions } from './chats';

const TASK_OPENING =
	"You run a background task of the user's personal assistant in Kucedr, a desktop app on their own computer. Nobody reads along and nobody can answer a question while you work: do the task to its end, then reply with a short report of what you did and what is left.";
const CHANNEL_OPENING =
	"You answer as the user's personal assistant in Kucedr, a desktop app on their own computer, in a chat that reaches them through a chat app.";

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
			let runtime: ReturnType<typeof resolveRuntime>;
			try {
				if (schedule.harness && resolveWorkspace(schedule.workspaceId ?? DEFAULT_WORKSPACE).case) throw new Error(phrase('taskHarnessSealed'));
				runtime = schedule.harness ? undefined : resolveRuntime(schedule);
			} catch (error) {
				return {
					error: error instanceof Error ? error.message : String(error),
					usage: { tokens: 0, costMicros: 0, unknownCalls: 0 },
				};
			}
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
			this.staff?.lead(sessionId, chains.get(schedule.id) ?? [schedule.id]);
			signal.addEventListener('abort', () => this.cancel(runId), { once: true });
			// A task with a folder of its own works there in place of the workspace files; a run on a copy works on the copy.
			await withinWorkspace(workspaceId, async () => {
				const folder = schedule.folder && runFolder(schedule.folder);
				return relocate(options?.files ?? folder, () => this.dispatch(schedule.prompt, 'tasks', {
					type: 'background',
					sessionId,
					runId,
					toolsDeny: deniedTools(schedule),
					picks: {
						...(schedule.skills ? { skills: schedule.skills } : {}),
						...(schedule.mcp || schedule.toolsAllow ? { mcp: schedule.mcp ?? [] } : {}),
					},
					...(schedule.effort ? { effort: schedule.effort } : {}),
					...(schedule.harness ? { harness: schedule.harness } : {}),
					...(budget ? { budget } : {}),
					streamEvent: (event) => {
						if (event.type === 'model_usage') calls += 1;
						if (event.type === 'tool_call_start') emitLimited('task.progress', `task/${schedule.id}`, { step: (steps += 1) });
						if (event.type === 'run_state' && event.state === 'error') failure = event.label;
						if (event.type === 'run_finished' && event.stopReason === 'timeout')
							failure = phrase('runTimedOut');
						if (event.type === 'run_finished' && event.stopReason === 'error')
							failure ??= phrase('runFailed');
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
				}));
			}).then(
				({ stopReason }) => {
					cancelled = stopReason === 'cancelled';
				},
				(error: unknown) => {
					failure = error instanceof Error ? error.message : String(error);
				}
			);
			registry.terminate(sessionId);
			const stopped = budget?.monthStopped
				? ('month' as const)
				: budget !== undefined &&
					  ceiling !== undefined &&
					  (budget.exhausted ||
							budget.usage.inputTokens + budget.usage.outputTokens + budget.estimatedTokens >=
								ceiling)
					? ('tokens' as const)
					: undefined;
			if (stopped === 'month') failure = phrase('runMonthlyCeiling');
			if (stopped === 'tokens') failure = phrase('runTokenCeiling', { ceiling });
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
		// A chat that came from a channel, run with nobody at a window, in the workspace it works in: nobody can approve anything
		// there, so nothing is asked. A report that woke the chat is not the user's word: it neither moves the chat nor answers a
		// bot's permission request, and changes no bot.
		const channel = main && options.windowId === undefined ? channelSession(sessionId) : undefined;
		const linked = channel && channelReader(sessionId) ? channel : undefined;
		const sender = linked !== undefined && options.writtenAt !== undefined;
		const anonymous = main && isAnonymous(currentWorkspace().sessions, sessionId);
		const harness = main ? this.harness(sessionId) : category === 'task' ? options.harness : undefined;
		const input: RuntimeInput = {
			...this.input(record, {
				effort: options.effort,
				toolsDeny: options.toolsDeny,
				toolsAllow: options.toolsAllow,
				...(harness ? { capabilities: harnessPromptCapabilities(harness.id), persist: true } : {}),
				...(linked && !sender && options.internal ? { internal: channelReport(linked.id, options.internal) } : {}),
			}),
			...(channel ? { type: 'background' as const } : {}),
		};
		const { providerId, model } = input;
		const route = providerId && model ? { providerId, modelId: model } : undefined;
		const off = channel ? (channelPicks(channel.id).without ?? []) : [];
		const bots = !anonymous && !off.includes('bot');
		const own = (on: (id: string) => boolean): Tool[] => [
			pluginTool,
			...(this.staff && on('bot') && bots
				? [this.staff.tool(sessionId, sender || (options.windowId !== undefined && !options.internal), options.writtenAt ?? queuedAt)]
				: []),
			...(this.staff && on('bot') && bots ? this.staff.board() : []),
			workspaceTool(sessionId, linked && { id: linked.id, sender }),
		];
		return {
			input,
			...(memory ? { memory } : {}),
			...(options.budget ? { budget: options.budget } : {}),
			...(harness
				? {
						unlimited: true,
						events: (session, signal) =>
							codedRun(session, input, signal, {
								harness,
								// A task has none of the main agent's own tools, the memory or the profiles on a model either.
								tools: main ? [...own(() => true), channelsTool].filter((tool) => !off.includes(tool.id)) : [],
								...(main ? {} : { opening: TASK_OPENING }),
								...(linked ? { opening: `${CHANNEL_OPENING}\n\n${channelNote(linked.id, linked.conversation)}`, unattended: true } : {}),
								note: () => (main && !off.includes('bot') ? (this.staff?.note() ?? '') : ''),
								coding: this.coding,
								...(main ? { memory, profile: true } : {}),
								resources: this.resources,
							}),
					}
				: {}),
			...(category === 'task' && options.picks ? { parts: options.picks } : {}),
			...(main && !harness
				? {
						parts: {
							own,
							profile: [IDENTITY_FILE, SOUL_FILE, USER_FILE],
							subagentModel: getSubagentModel,
							// What the bots are at holds words of other chats, and what they are sent stays in theirs, so an anonymous one has none.
							note: (on) =>
								[
									digest(sessionId, currentWorkspace().id),
									!on('bot') || off.includes('bot') ? '' : anonymous ? "This chat is anonymous, so the user's bots cannot be used in it: they keep what they are sent. Say so when they are asked for." : this.staff?.note(!channel),
								].filter(Boolean).join('\n\n'),
							...(linked ? { ending: channelNote(linked.id, linked.conversation), unattended: true, security: { granted: true } } : {}),
							...(channel ? channelPicks(channel.id) : {}),
						},
					}
				: {}),
			// After /new the channel goes on in another chat; what bots still do for the one before it is told there. A sealed case has
			// a chat of its own, and its work is told only in that one.
			...(sender
				? {
						opened: () => {
							const here = currentWorkspace();
							const sealed = (id: string): boolean => Boolean(here.case) || readWorkspaces().some((entry) => entry.id === id && entry.sealed);
							this.staff?.moved((from, at) => channelSession(from)?.id === linked.id && (at === here.id || !sealed(at)), sessionId);
						},
					}
				: {}),
			...(memory ? { keep: ({ id, messages }) => memory.capture(id, messages, route, false) } : {}),
		};
	}

	protected override asked(sessionId: string): string | undefined {
		return this.staff?.asked(sessionId);
	}

	// Whether a coding agent may answer in a chat. A chat from a chat app, an anonymous chat and a sealed case stay on a model:
	// nobody could answer the agent there, and what it keeps of a session and the calls it makes are out of the app's hands.
	private codable(sessionId: string): boolean {
		const { sessions, case: sealed } = currentWorkspace();
		return !sealed && !channelSession(sessionId) && !isAnonymous(sessions, sessionId);
	}

	// The coding agent that answers in a chat of the user's: the one picked for it, and in a new chat the one new chats start on.
	// A chat from a channel runs on the one set for the channel, outside a sealed case.
	protected override harness(sessionId: string): ChatHarness | undefined {
		const channel = channelSession(sessionId);
		if (channel) return currentWorkspace().case ? undefined : channelRecord(channel.id).harness;
		if (!this.codable(sessionId)) return undefined;
		const chosen = this.getSessionModel(sessionId);
		return chosen ? chosen.harness : getHarness();
	}

	// A chat from a channel runs on the model set for the channel; with none set, on the default one.
	protected override model(sessionId: string): MemoryRoute | undefined {
		const channel = channelSession(sessionId);
		return channel ? channelRecord(channel.id).model : undefined;
	}

	// What the prompt shows for a chat: its model, the coding agent that answers in its place, and whether one can be picked.
	override shownModel(sessionId: string): NonNullable<ReturnType<Chats['shownModel']>> & { agents?: boolean } {
		const chosen = this.getSessionModel(sessionId);
		const harness = this.harness(sessionId);
		return {
			providerId: chosen?.providerId || getProviderId() || '',
			modelId: chosen?.modelId || getModelId() || '',
			...(harness ? { harness } : {}),
			...(this.codable(sessionId) ? { agents: true } : {}),
		};
	}

	// Picks the coding agent that answers in a chat, and in new chats from now on; false where none may answer.
	setSessionHarness(sessionId: string, harness: ChatHarness): boolean {
		if (!this.codable(sessionId)) return false;
		const { providerId, modelId } = this.shownModel(sessionId);
		this.setSessionModel(sessionId, { providerId, modelId, harness });
		setHarness(harness);
		return true;
	}

	override getSessionSnapshot(sessionId: string, anywhere = false): AgentSessionSnapshot {
		return { ...super.getSessionSnapshot(sessionId, anywhere), ...(channelSession(sessionId) ? { channel: true } : {}) };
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
