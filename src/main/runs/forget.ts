import { rmSync } from 'node:fs';
import { runFile } from './file';
import { flushTail } from './flush';
import { runRecords } from './records';
import { saveRuns } from './save';
import { liveRuns } from './state';

export function forgetRuns(chatId: string): void {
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
}
