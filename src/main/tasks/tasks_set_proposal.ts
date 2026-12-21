import { getSchedule } from './tasks_get_schedule';
import { update } from './tasks_update';
import type { TaskProposal, TaskSchedule } from './tasks_types';

export function setProposal(
	scheduleId: string,
	proposalId: string,
	patch: Partial<TaskProposal>
): TaskProposal {
	const schedule = getSchedule(scheduleId);
	const run = schedule.runs?.find((candidate) => candidate.proposal?.id === proposalId);
	if (run?.proposal?.state !== 'pending') throw new Error('This proposal is no longer pending.');
	const proposal = { ...run.proposal, ...patch };
	const runs: TaskSchedule['runs'] = schedule.runs?.map((candidate) =>
		candidate === run ? { ...candidate, proposal } : candidate
	);
	update(schedule.id, { runs });
	return proposal;
}
