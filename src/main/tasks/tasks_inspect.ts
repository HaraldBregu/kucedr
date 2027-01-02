import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { diff } from './tasks_diff';
import { getSchedule } from './tasks_get_schedule';
import { proposalDir } from './tasks_proposal_dir';
import { phrase } from '../phrase';

export async function inspectProposal(scheduleId: string, proposalId: string, file: string): Promise<string> {
	const schedule = getSchedule(scheduleId);
	const proposal = schedule.runs?.find((run) => run.proposal?.id === proposalId)?.proposal;
	const listed = proposal?.files.find((candidate) => candidate.path === file);
	if (!listed) throw new Error('Invalid task proposal.');
	const root = proposal?.folder ?? resolveWorkspace(schedule.workspaceId ?? DEFAULT_WORKSPACE).files;
	const found = await diff(proposalDir(scheduleId, proposalId), root, [listed], Infinity).catch(() => {
		throw new Error(phrase('proposalExpired'));
	});
	return found.diff;
}
