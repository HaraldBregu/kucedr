import type { ModelReasoningEffort } from '../../shared/agent_types';
import type { BotTrigger } from '../../shared/bot';
import type { ChatHarness } from '../../shared/coding_types';

export interface TaskJobInfo {
	readonly id: string;
	readonly name: string;
	readonly description?: string;
	readonly expression: string;
	readonly createdAt: string;
	readonly updatedAt: string;
}

export interface TaskScheduledTask {
	id: string;
	title: string;
	description?: string;
	createdAt: string;
	updatedAt: string;
}

export interface TaskSchedule {
	id: string;
	name: string;
	description?: string;
	cronExpression?: string;
	/** Waits for the user's approval before it runs: set when the agent creates the task or changes what it does or may use. */
	pending?: true;
	/** Switched off by the user: it starts neither by itself nor by hand until switched on again. */
	disabled?: true;
	prompt: string;
	toolsAllow?: string[];
	/** Skills the task may load, by name; left out, every skill when its tools have the skill tool. */
	skills?: string[];
	/** MCP tools the task may use, each as mcp__<server id>__<tool name>; left out, none when toolsAllow is set. */
	mcp?: string[];
	/** Absolute path of the folder the task works in, in place of the workspace files. */
	folder?: string;
	model?: TaskModel;
	/** The coding agent the task runs on in place of a model. */
	harness?: ChatHarness;
	/** Chat the agent created this task from; a finished run reports back into it. */
	originChatId?: string;
	sessionIds: string[];
	workspaceId?: string;
	lastRun?: { at: string; error?: string };
	/** Newest first, at most 20. */
	runs?: TaskRun[];
	ceilings?: TaskCeilings;
	spend?: TaskSpend;
	failures?: number;
	queue?: TaskQueue;
	/** Run on a copy of the folder and let the user accept or discard the changes. */
	propose?: boolean;
	/** Run once at start when a scheduled time passed while the app was closed. */
	catchUp?: boolean;
	/** When its times last changed; one before that is not made up. Left out, updatedAt. */
	since?: string;
	fileTrigger?: TaskFileTrigger;
	/** Run on a loopback webhook; the token is sealed with the OS keystore. */
	webhook?: { token: string };
	trigger?: TaskStart;
	/** Further triggers of a kind its own field above holds already; any one of them all starts the task. */
	also?: TaskFurther[];
	effort?: ModelReasoningEffort;
	createdAt: string;
	updatedAt: string;
}

export interface TaskFileTrigger {
	/** Folder inside the workspace files, relative to them; empty is the files folder itself. */
	folder: string;
	/** Plain ending such as `.md`, no glob. */
	suffix?: string;
	/** Quiet period before the run starts; 30 by default. */
	quietSeconds?: number;
}

export interface TaskModel {
	providerId: string;
	modelId: string;
}

export interface TaskRun {
	at: string;
	sessionId?: string;
	error?: string;
	trigger?: TaskTrigger;
	durationMs?: number;
	usage?: TaskUsage;
	stopped?: 'tokens' | 'month';
	cancelled?: true;
	read?: boolean;
	proposal?: TaskProposal;
}

export interface TaskProposalFile {
	path: string;
	status: 'added' | 'modified';
	/** Not copied back on accept; its proposed change is kept. */
	skipped?: boolean;
}

export interface TaskProposal {
	id: string;
	state: 'pending' | 'accepted' | 'discarded';
	/** Every changed file. */
	files: TaskProposalFile[];
	/** Unified diff, capped in size. */
	diff: string;
	/** The diff does not show every change. */
	truncated?: boolean;
	/** Hash of the file list and the proposed contents. An approval names the one it reviewed. */
	digest?: string;
	/** The folder the run worked on a copy of; left out, the workspace files. */
	folder?: string;
	applied?: number;
	skipped?: number;
}

export interface TaskQueueItem {
	id: string;
	text: string;
	attempts: number;
	error?: string;
}

export interface TaskQueue {
	items: TaskQueueItem[];
	/** Newest first, at most 50. */
	dead: TaskQueueItem[];
	retries?: number;
}

export interface TaskQueueRequest {
	items: string[];
	retries?: number;
	clearDead?: boolean;
}

export type TaskStart = Extract<BotTrigger, { kind: 'start' | 'page' | 'event' | 'task' | 'device' }>;

/** A trigger beside the first of its kind; a task has one webhook at most. */
export type TaskFurther = Exclude<BotTrigger, { kind: 'webhook' }>;

/** Everything that starts a task, one trigger or a list; null or an empty list is nothing. */
export type TaskTriggers = BotTrigger | readonly BotTrigger[] | null;

export type TaskTrigger = 'schedule' | 'manual' | 'files' | 'webhook' | TaskStart['kind'];

export interface TaskCeilings {
	runTokens?: number;
	monthMicros?: number;
}

export interface TaskUsage {
	tokens: number;
	costMicros: number;
	unknownCalls: number;
	credits?: number;
}

export type TaskSpend = TaskUsage & { month: string };

export type TaskHold = 'month' | 'unknown';

export interface TaskRunResult {
	cancelled?: true;
	error?: string;
	proposal?: TaskProposal;
	report?: string;
	stopped?: 'tokens' | 'month';
	usage?: TaskUsage;
}

export interface TaskLink {
	url: string;
	title?: string;
}

export type TaskReport = TaskRun & { taskId: string; name: string; report: string; links: TaskLink[] };

export type TaskStatus = TaskSchedule & {
	spend: TaskSpend;
	running: boolean;
	nextRun?: string;
	held?: TaskHold;
};

export type TaskScheduleCreateRequest = Omit<
	TaskSchedule,
	| 'id'
	| 'createdAt'
	| 'updatedAt'
	| 'since'
	| 'sessionIds'
	| 'lastRun'
	| 'runs'
	| 'workspaceId'
	| 'spend'
	| 'failures'
	| 'queue'
	| 'webhook'
	| 'trigger'
	| 'also'
> & {
	queue?: TaskQueueRequest;
	trigger?: TaskTriggers;
};

export type TaskScheduleUpdateRequest = Partial<
	Omit<
		TaskSchedule,
		| 'id'
		| 'createdAt'
		| 'updatedAt'
		| 'since'
		| 'lastRun'
		| 'runs'
		| 'workspaceId'
		| 'spend'
		| 'failures'
		| 'model'
		| 'harness'
		| 'originChatId'
		| 'queue'
		| 'fileTrigger'
		| 'webhook'
		| 'trigger'
		| 'also'
		| 'effort'
		| 'folder'
		| 'disabled'
	>
> & {
	disabled?: boolean;
	model?: TaskModel | null;
	harness?: ChatHarness | null;
	folder?: string | null;
	queue?: TaskQueueRequest | null;
	fileTrigger?: TaskFileTrigger | null;
	trigger?: TaskTriggers;
	effort?: ModelReasoningEffort | null;
};

export interface TaskRuntime {
	providerId: string;
	modelId: string;
	options: Record<string, unknown>;
}

/** Shape persisted to the tasks electron-store file. */
export interface PersistedTaskState {
	enabled?: boolean;
	providerId?: string;
	modelId?: string;
	schedules: TaskSchedule[];
}

export const DEFAULT_TASK_STATE: PersistedTaskState = { schedules: [] };

export type TaskFunctionId =
	| 'create_schedule'
	| 'update_schedule'
	| 'delete_schedule'
	| 'get_schedule'
	| 'list_schedules'
	| 'run_schedule_now';

export interface TaskFunctionInput {
	create_schedule: { request: TaskScheduleCreateRequest };
	update_schedule: { scheduleId: string; request: TaskScheduleUpdateRequest };
	delete_schedule: { scheduleId: string };
	get_schedule: { scheduleId: string };
	list_schedules: Record<string, never>;
	run_schedule_now: { scheduleId: string };
}

export interface TaskFunctionResult {
	create_schedule: TaskSchedule;
	update_schedule: TaskSchedule;
	delete_schedule: void;
	get_schedule: TaskSchedule;
	list_schedules: TaskSchedule[];
	run_schedule_now: TaskScheduledTask;
}

export interface TaskRunOptions {
	/** Folder the run works in instead of the workspace folder. */
	files?: string;
}

export type TaskRunner = (
	schedule: TaskSchedule,
	signal: AbortSignal,
	options?: TaskRunOptions
) => Promise<TaskRunResult>;
