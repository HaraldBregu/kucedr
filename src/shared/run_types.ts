export type ScriptRunState = 'running' | 'failed' | 'done' | 'interrupted';

export interface ScriptRun {
	readonly id: string;
	readonly command: string;
	readonly workdir: string;
	readonly workspaceId: string;
	readonly chatId: string;
	readonly source: 'interactive' | 'task' | 'child';
	readonly startedAt: string;
	readonly state: ScriptRunState;
	readonly endedAt?: string;
	readonly exitCode?: number;
	readonly signal?: string;
}
