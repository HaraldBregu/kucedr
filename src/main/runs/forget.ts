import { rmSync } from 'node:fs';
import { emit } from '../events/emit';
import { runFile } from './file';
import { flushTail } from './flush';
import { removeOutputs } from './outputs';
import { runRecords } from './records';
import { saveRuns } from './save';
import { liveRuns } from './state';

export function forgetRuns(chatId: string): void {
	removeOutputs(chatId);
	const records = runRecords();
	const gone = [...records.values()].filter((run) => run.chatId === chatId);
	if (gone.length === 0) return;
	for (const run of gone) {
		records.delete(run.id);
		liveRuns.delete(run.id);
		flushTail(run.id);
		rmSync(runFile(`${run.id}.log`), { force: true });
	}
	saveRuns();
	for (const run of gone)
		if (run.state === 'running')
			emit('script.exited', `script/${run.id}`, {
				durationMs: Date.now() - Date.parse(run.startedAt),
				signal: 'SIGTERM',
			});
}
