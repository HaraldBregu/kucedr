import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { currentWorkspace } from '../workspaces/current';
import { listWorkspaces } from '../workspaces/list';
import { channelRecord } from './record';

export function channelReport(id: string, report: string): string {
	const workspaces = listWorkspaces();
	const { id: hereId, case: sealed } = currentWorkspace();
	const { workspace = DEFAULT_WORKSPACE } = channelRecord(id);
	const here = workspaces.find((entry) => entry.id === hereId)?.name;
	const there = workspaces.find((entry) => entry.id === workspace) ?? workspaces[0]!;
	const elsewhere =
		workspace === hereId
			? ''
			: sealed || there.sealed
				? ` The user's next message goes to "${there.name}", to another chat that knows nothing of this. Tell them which workspace this is about and ask nothing that a plain yes would answer. When you need an answer, tell them to ask for "${here}" first and to write it there.`
				: ` The chat itself works in "${there.name}" by now: tell the user which workspace this is about, and switch to it before you act on this in a later turn. If their last message above has no answer yet, it goes on in "${there.name}" by itself: leave it alone in this turn.`;
	return `This is about work in the workspace "${here}".${elsewhere}\n\n${report}`;
}
