import { writeFileAtomic } from '../browser/write';
import { emit } from '../events/emit';
import { seal } from '../vault/seal';
import { runFile } from './file';
import { runRecords } from './records';
import { saveRuns } from './save';
import { liveRuns, MAX_RUN_LOG } from './state';

export function finishRun(id: string, exitCode: number | null, signal: string | null): void {
	const run = runRecords().get(id);
	const live = liveRuns.get(id);
	liveRuns.delete(id);
	if (!run) return;
	try {
		if (live) writeFileAtomic(runFile(`${id}.log`), seal(live.output().slice(-MAX_RUN_LOG)));
	} catch (error) {
		console.warn('[Runs]', `The output of run ${id} could not be saved.`, error);
	}
	runRecords().set(id, {
		...run,
		state: exitCode === 0 ? 'done' : 'failed',
		endedAt: new Date().toISOString(),
		...(exitCode === null ? {} : { exitCode }),
		...(signal ? { signal } : {}),
	});
	saveRuns();
	emit('script.exited', `script/${id}`, {
		durationMs: Date.now() - Date.parse(run.startedAt),
		...(exitCode === null ? {} : { exitCode }),
		...(signal ? { signal } : {}),
	});
}
