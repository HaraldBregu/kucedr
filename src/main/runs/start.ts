import type { ScriptRun } from '../../shared/run_types';
import { emit } from '../events/emit';
import { runRecords } from './records';
import { saveRuns } from './save';
import { liveRuns, type LiveRun } from './state';

export function startRun(run: Omit<ScriptRun, 'state'>, live: LiveRun): void {
	runRecords().set(run.id, { ...run, state: 'running' });
	liveRuns.set(run.id, live);
	saveRuns();
	emit('script.started', `script/${run.id}`, { workspaceId: run.workspaceId, chatId: run.chatId });
}
