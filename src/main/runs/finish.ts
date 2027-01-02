import { emit } from '../events/emit';
import { flushOutput } from '../events/flush';
import { runRecords } from './records';
import { flushTail } from './flush';
import { saveRuns } from './save';
import { liveRuns } from './state';
import { saveTail } from './tail';

export function finishRun(id: string, exitCode: number | null, signal: string | null): void {
	const run = runRecords().get(id);
	const live = liveRuns.get(id);
	liveRuns.delete(id);
	flushTail(id);
	if (!run || run.state === 'interrupted') return;
	if (live) saveTail(id, live);
	runRecords().delete(id);
	runRecords().set(id, {
		...run,
		state: exitCode === 0 ? 'done' : 'failed',
		endedAt: new Date().toISOString(),
		...(exitCode === null ? {} : { exitCode }),
		...(signal ? { signal } : {}),
	});
	saveRuns();
	flushOutput(`script/${id}`);
	emit('script.exited', `script/${id}`, {
		durationMs: Date.now() - Date.parse(run.startedAt),
		...(exitCode === null ? {} : { exitCode }),
		...(signal ? { signal } : {}),
	});
}
