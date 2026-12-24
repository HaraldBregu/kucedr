import fs from 'node:fs/promises';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { collect } from './tasks_collect';
import { prepare } from './tasks_prepare';
import { proposalDir } from './tasks_proposal_dir';
import { pruneProposals } from './tasks_prune';
import type { TaskRunner, TaskRunResult, TaskSchedule } from './tasks_types';

export async function propose(
	run: TaskRunner,
	schedule: TaskSchedule,
	signal: AbortSignal,
	id: string
): Promise<TaskRunResult> {
	await pruneProposals();
	const source = resolveWorkspace(schedule.workspaceId ?? DEFAULT_WORKSPACE).files;
	const dir = proposalDir(schedule.id, id);
	const free = { tokens: 0, costMicros: 0, unknownCalls: 0 };
	let files: string;
	try {
		files = await prepare(source, dir);
	} catch (error) {
		return { error: error instanceof Error ? error.message : String(error), usage: free };
	}
	if (signal.aborted) {
		await fs.rm(dir, { recursive: true, force: true });
		return { cancelled: true, usage: free };
	}
	const result = await run(schedule, signal, { files }).catch(
		(error): TaskRunResult => ({ error: error instanceof Error ? error.message : String(error) })
	);
	const proposal = await collect(id, dir, source);
	return proposal ? { ...result, proposal } : result;
}
