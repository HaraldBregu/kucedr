import fs from 'node:fs/promises';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { apply } from './tasks_apply';
import { changes } from './tasks_changes';
import { getSchedule } from './tasks_get_schedule';
import { readManifest } from './tasks_manifest';
import { proposalDir } from './tasks_proposal_dir';
import { setProposal } from './tasks_set_proposal';
import type { TaskProposal } from './tasks_types';

export async function acceptProposal(scheduleId: string, proposalId: string): Promise<TaskProposal> {
	const schedule = getSchedule(scheduleId);
	const root = resolveWorkspace(schedule.workspaceId ?? DEFAULT_WORKSPACE).files;
	const dir = proposalDir(scheduleId, proposalId);
	const manifest = await readManifest(dir).catch(() => {
		throw new Error('This proposal has expired.');
	});
	let applied = 0;
	const files = await changes(dir, root);
	for (const file of files) if (await apply(dir, root, manifest, file).catch(() => false)) applied += 1;
	const proposal = setProposal(scheduleId, proposalId, {
		state: 'accepted',
		applied,
		skipped: files.length - applied,
	});
	await fs.rm(dir, { recursive: true, force: true });
	return proposal;
}
