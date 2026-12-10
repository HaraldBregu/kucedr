export interface LiveRun {
	stop(): void;
	output(): string;
}

export const MAX_RUN_LOG = 200_000;
export const liveRuns = new Map<string, LiveRun>();
export const runListeners = new Set<() => void>();
export const pendingTails = new Map<string, { bytes: number; timer?: NodeJS.Timeout }>();
