import fs from 'node:fs/promises';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { apply } from './tasks_apply';
import { changes } from './tasks_changes';
import { diff } from './tasks_diff';
import { digest } from './tasks_digest';
import { getSchedule } from './tasks_get_schedule';
import { readManifest } from './tasks_manifest';
import { ended } from './tasks_module_state';
import { proposalDir } from './tasks_proposal_dir';
import { setProposal } from './tasks_set_proposal';
import type { TaskProposal, TaskProposalFile } from './tasks_types';
import { phrase } from '../phrase';

const accepting = new Set<string>();

export async function acceptProposal(
	scheduleId: string,
	proposalId: string,
	reviewed: string
): Promise<TaskProposal> {
	const schedule = getSchedule(scheduleId);
	const proposal = schedule.runs?.find((run) => run.proposal?.id === proposalId)?.proposal;
	if (proposal?.state !== 'pending' || accepting.has(proposalId)) {
		throw new Error(phrase('proposalDone'));
	}
	const root = proposal.folder ?? resolveWorkspace(schedule.workspaceId ?? DEFAULT_WORKSPACE).files;
	const dir = proposalDir(scheduleId, proposalId);
	accepting.add(proposalId);
	try {
		const manifest = await readManifest(dir).catch(() => {
			throw new Error(phrase('proposalExpired'));
		});
		const found = await changes(dir, root);
		const current = await digest(dir, found);
		if (current.digest !== reviewed) {
			return setProposal(scheduleId, proposalId, {
				files: found,
				...(await diff(dir, root, found)),
				digest: current.digest,
			});
		}
		const files: TaskProposalFile[] = [];
		for (const [index, file] of found.entries()) {
			ended.set(scheduleId, Date.now());
			const copied = await apply(dir, root, manifest, file, current.hashes[index]!).catch(() => false);
			files.push(copied ? file : { ...file, skipped: true });
		}
		const skipped = files.filter((file) => file.skipped).length;
		const accepted = setProposal(scheduleId, proposalId, {
			state: 'accepted',
			files,
			applied: files.length - skipped,
			skipped,
		});
		if (skipped === 0) await fs.rm(dir, { recursive: true, force: true });
		return accepted;
	} finally {
		accepting.delete(proposalId);
	}
}
