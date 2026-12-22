import { z } from 'zod';
import { DEFAULT_WORKSPACE } from '../../../../shared/workspaces_types';
import { channelRecord } from '../../../channels/record';
import { currentWorkspace } from '../../../workspaces/current';
import { listWorkspaces } from '../../../workspaces/list';
import { namedWorkspace } from '../../../workspaces/named';
import type { Tool } from '../../types';
import { tool } from '../tool';

export function workspaceTool(sessionId: string, channel?: { readonly id: string; readonly sender: boolean }): Tool {
	return tool({
		id: 'workspace',
		category: 'system',
		name: 'Workspace',
		description:
			"The user's workspaces. action list returns each with its name and the path of its folder: current marks the one this chat works in, sealed a sealed case, missing one whose folder was not found." +
			(channel
				? " action switch moves this chat to the workspace called name. The turn goes on there by itself with the same request, so call it alone, before the work that belongs there. Into or out of a sealed case nothing goes along: this turn ends where it is, and the user's next message goes to the other chat. It works only in a turn started by a message from the user."
				: ' This chat stays in its workspace: to work in another one, the user picks it in the app and writes in a chat there.'),
		inputSchema: channel
			? z.object({
					action: z.enum(['list', 'switch']),
					name: z.string().trim().min(1).optional().describe('switch: the name of the workspace to work in from now on.'),
				})
			: z.object({ action: z.enum(['list']) }),
		execute: ({ action, name }: { action: 'list' | 'switch'; name?: string }) => {
			if (action === 'list')
				return listWorkspaces().map((entry) => ({
					name: entry.name,
					folder: entry.folder,
					...(entry.id === currentWorkspace().id ? { current: true } : {}),
					...(entry.sealed ? { sealed: true } : {}),
					...(entry.missing ? { missing: true } : {}),
				}));
			if (!channel) throw new Error('only a chat from a chat app can be moved.');
			if (!name) throw new Error('switch needs name.');
			const { id, sender } = channel;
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
