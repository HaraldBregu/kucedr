export interface WorkEventPayloads {
	'task.started': { workspaceId: string };
	'task.progress': { step: number };
	'task.finished': { durationMs: number };
	'task.failed': { durationMs: number };
	'script.started': { workspaceId: string; chatId: string };
	'script.output': { bytes: number };
	'script.exited': { durationMs: number; exitCode?: number; signal?: string };
	'agent.state': { state: 'thinking' | 'waiting' | 'blocked' };
	'tool.called': { tool: string };
	'tool.denied': { tool: string };
}

export type WorkEventType = keyof WorkEventPayloads;

export type WorkEvent = {
	[T in WorkEventType]: {
		readonly id: string;
		readonly type: T;
		readonly ts: string;
		readonly source: string;
		readonly subject?: string;
		readonly schema: 1;
		readonly payload: WorkEventPayloads[T];
	};
}[WorkEventType];

export interface BoardEntry {
	readonly kind: 'script' | 'task';
	readonly id: string;
	readonly state: 'running' | 'done' | 'failed';
	readonly startedAt: string;
	readonly endedAt?: string;
	readonly workspaceId: string;
	readonly chatId?: string;
	readonly exitCode?: number;
	readonly signal?: string;
}
