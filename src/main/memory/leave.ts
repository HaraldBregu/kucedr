import { workspaceSessions } from '../workspaces/sessions';
import type { Workspace } from '../workspaces/types';
import { memoryFor } from './for';
import { said } from './said';

export async function leaveCase(from: Workspace, to: Workspace): Promise<void> {
	await memoryFor(to).disregard(
		workspaceSessions(from.sessions, from.id).map((id) => ({
			id,
			messages: said(id, from.sessions),
		}))
	);
}
