import type { ScriptRun } from '../../shared/run_types';
import { runRecords } from './records';

export function listRuns(): ScriptRun[] {
	return [...runRecords().values()].reverse();
}
