import { writeFileAtomic } from '../browser/write';
import { seal } from '../vault/seal';
import { runFile } from './file';
import { MAX_RUN_LOG, type LiveRun } from './state';

export function saveTail(id: string, live: LiveRun): void {
	try {
		writeFileAtomic(runFile(`${id}.log`), seal(live.output().slice(-MAX_RUN_LOG)));
	} catch (error) {
		console.warn('[Runs]', `The output of run ${id} could not be saved.`, error);
	}
}
