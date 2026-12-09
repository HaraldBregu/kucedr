import type { ScriptRun } from '../../../../shared/run_types';

export function earlierSummary(run: ScriptRun) {
	return {
		sessionId: run.id,
		command: run.command,
		workdir: run.workdir,
		startedAt: Date.parse(run.startedAt),
		endedAt: run.endedAt,
		exited: true,
		interrupted: run.state === 'interrupted',
		exitCode: run.exitCode,
		exitSignal: run.signal,
		earlierRun: true,
	};
}
