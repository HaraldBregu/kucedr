import fs from 'node:fs/promises';
import { proposalDir } from './tasks_proposal_dir';
import { setProposal } from './tasks_set_proposal';
import type { TaskProposal } from './tasks_types';

export async function discardProposal(scheduleId: string, proposalId: string): Promise<TaskProposal> {
	const proposal = setProposal(scheduleId, proposalId, { state: 'discarded' });
	await fs.rm(proposalDir(scheduleId, proposalId), { recursive: true, force: true });
	return proposal;
}
