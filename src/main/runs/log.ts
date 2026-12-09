import { existsSync } from 'node:fs';
import { readSealed } from '../vault/read';
import { runFile } from './file';
import { runRecords } from './records';
import { liveRuns, MAX_RUN_LOG } from './state';

export function readRunLog(id: string): string {
	if (!runRecords().has(id)) return '';
	const live = liveRuns.get(id);
	if (live) return live.output().slice(-MAX_RUN_LOG);
	const file = runFile(`${id}.log`);
	return existsSync(file) ? readSealed(file) : '';
}
