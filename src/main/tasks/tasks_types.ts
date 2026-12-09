export interface TaskJobInfo {
	readonly id: string;
	readonly name: string;
	readonly description?: string;
	readonly expression: string;
	readonly enabled: boolean;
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
	enabled: boolean;
	prompt: string;
	toolsAllow?: string[];
	sessionIds: string[];
	workspaceId?: string;
	lastRun?: { at: string; error?: string };
	/** Newest first, at most 20. */
	runs?: TaskRun[];
	ceilings?: TaskCeilings;
	spend?: TaskSpend;
	failures?: number;
	/** Run once at start when a scheduled time passed while the app was closed. */
	catchUp?: boolean;
	createdAt: string;
	updatedAt: string;
}

export interface TaskRun {
	at: string;
	sessionId?: string;
	error?: string;
	trigger?: TaskTrigger;
	durationMs?: number;
	usage?: TaskUsage;
	stopped?: 'tokens';
	read?: boolean;
}

export type TaskTrigger = 'schedule' | 'manual';

export interface TaskCeilings {
	runTokens?: number;
	monthMicros?: number;
}

export interface TaskUsage {
	tokens: number;
	costMicros: number;
	unknownCalls: number;
}

export type TaskSpend = TaskUsage & { month: string };

export type TaskHold = 'month' | 'unknown';

export interface TaskRunResult {
	error?: string;
	stopped?: 'tokens';
	usage?: TaskUsage;
}

export type TaskReport = TaskRun & { taskId: string; name: string; report: string };

export type TaskStatus = TaskSchedule & {
	spend: TaskSpend;
	running: boolean;
	nextRun?: string;
	held?: TaskHold;
	disarmed: boolean;
};

export type TaskScheduleCreateRequest = Omit<
	TaskSchedule,
	| 'id'
	| 'createdAt'
	| 'updatedAt'
	| 'enabled'
	| 'sessionIds'
	| 'lastRun'
	| 'runs'
	| 'workspaceId'
	| 'spend'
	| 'failures'
> & {
	enabled?: boolean;
};

export type TaskScheduleUpdateRequest = Partial<
	Omit<
		TaskSchedule,
		'id' | 'createdAt' | 'updatedAt' | 'lastRun' | 'runs' | 'workspaceId' | 'spend' | 'failures'
	>
>;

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
	| 'pause_schedule'
	| 'resume_schedule'
	| 'delete_schedule'
	| 'get_schedule'
	| 'list_schedules'
	| 'run_schedule_now';

export interface TaskFunctionInput {
	create_schedule: { request: TaskScheduleCreateRequest };
	update_schedule: { scheduleId: string; request: TaskScheduleUpdateRequest };
	pause_schedule: { scheduleId: string };
	resume_schedule: { scheduleId: string };
	delete_schedule: { scheduleId: string };
	get_schedule: { scheduleId: string };
	list_schedules: Record<string, never>;
	run_schedule_now: { scheduleId: string };
}

export interface TaskFunctionResult {
	create_schedule: TaskSchedule;
	update_schedule: TaskSchedule;
	pause_schedule: void;
	resume_schedule: void;
	delete_schedule: void;
	get_schedule: TaskSchedule;
	list_schedules: TaskSchedule[];
	run_schedule_now: TaskScheduledTask;
}

export type TaskRunner = (schedule: TaskSchedule, signal: AbortSignal) => Promise<TaskRunResult>;
