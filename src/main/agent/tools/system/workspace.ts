import { z } from 'zod';
import { DEFAULT_WORKSPACE } from '../../../../shared/workspaces_types';
import { channelRecord } from '../../../channels/record';
import { currentWorkspace } from '../../../workspaces/current';
import { listWorkspaces } from '../../../workspaces/list';
import { namedWorkspace } from '../../../workspaces/named';
import type { RuntimeInput, Tool } from '../../types';
import { tool } from '../tool';

export function switchWorkspaceTool({ id, sender }: NonNullable<RuntimeInput['channel']>, sessionId: string): Tool {
	return tool({
		id: 'switch_workspace',
		category: 'system',
		name: 'Switch workspace',
		description:
			"Move this chat to another of the user's workspaces, by a name listed under Chat app. The turn goes on there by itself with the same request, so call it alone, before the work that belongs there. Into or out of a sealed case nothing goes along: this turn ends where it is, and the user's next message goes to the other chat. It works only in a turn started by a message from the user.",
		inputSchema: z.object({ name: z.string().trim().min(1).describe('The name of the workspace to work in from now on.') }),
		execute: ({ name }) => {
			if (!sender) throw new Error('only a message from the user can move this chat. Tell them what is needed there.');
			const { id: here, case: sealed } = currentWorkspace();
			const { session, cases = {}, workspace = DEFAULT_WORKSPACE } = channelRecord(id);
			if (workspace !== here || ![session, ...Object.values(cases)].includes(sessionId))
				throw new Error('this chat has already moved, or the user has started a new one. Their next message goes on from there.');
			const workspaces = listWorkspaces();
			const target = namedWorkspace(name);
			if (!target) throw new Error(`no workspace is named "${name}". The workspaces are: ${workspaces.map((entry) => entry.name).join(', ')}.`);
			if (target.id === here) throw new Error(`this chat already works in "${target.name}".`);
			if (target.missing) throw new Error(`the folder of "${target.name}" was not found. The user can locate it in the app.`);
			channelRecord(id, (record) => {
				record.workspace = target.id;
			});
			const left = workspaces.find((entry) => entry.id === here)?.name;
			return sealed || target.sealed
				? `The user's next message goes to "${target.name}", to another chat that knows nothing of this one. This turn stays in "${left}": finish what was asked for here, leave what belongs there, and tell the user to write that there.`
				: `This chat moved from "${left}" to "${target.name}". The calls before this one ran in "${left}".`;
		},
	});
}
