import { runRecords } from './records';
import { saveRuns } from './save';
import { liveRuns } from './state';
import { saveTail } from './tail';

export function interruptRuns(): void {
	if (liveRuns.size === 0) return;
	const records = runRecords();
	for (const [id, live] of liveRuns) {
		const run = records.get(id);
		if (!run) continue;
		saveTail(id, live);
		records.set(id, { ...run, state: 'interrupted', endedAt: new Date().toISOString() });
	}
	liveRuns.clear();
	saveRuns();
}
