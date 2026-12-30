import type { TaskSchedule } from '../../../tasks';

// A task as the agent reads it: with its last runs only, and without the changes they proposed, whose text can be very long.
export function light({ runs, sessionIds: _sessionIds, ...task }: TaskSchedule) {
	return {
		...task,
		...(runs ? { runs: runs.slice(0, 5).map(({ proposal, ...run }) => ({ ...run, ...(proposal ? { proposal: proposal.state } : {}) })) } : {}),
	};
}
