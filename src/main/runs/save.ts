import { rmSync } from 'node:fs';
import { writeFileAtomic } from '../browser/write';
import { seal } from '../vault/seal';
import { runFile } from './file';
import { runRecords } from './records';
import { runListeners } from './state';

const MAX_RUNS = 100;

export function saveRuns(): void {
	const records = runRecords();
	try {
		const ended = [...records.values()].filter((run) => run.state !== 'running');
		for (const { id } of ended.slice(0, -MAX_RUNS)) {
			records.delete(id);
			rmSync(runFile(`${id}.log`), { force: true });
		}
		writeFileAtomic(runFile('runs.json'), seal(JSON.stringify([...records.values()])));
	} catch (error) {
		console.warn('[Runs]', 'The run history could not be saved.', error);
	}
	for (const listener of runListeners) listener();
}
