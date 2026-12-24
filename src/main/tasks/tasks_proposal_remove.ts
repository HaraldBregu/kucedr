import fs from 'node:fs/promises';
import { proposalDir } from './tasks_proposal_dir';

export async function removeProposals(scheduleId: string): Promise<void> {
	await fs.rm(proposalDir(scheduleId), { recursive: true, force: true });
}
