import { readdirSync, rmSync } from 'node:fs';
import { sessionMemoryPath } from '../../memory/session_path';
import { forgetRuns } from '../../runs/forget';
import type { Workspace } from '../../workspaces/types';
import { deleteSessionBySessionId } from './session_delete_session_by_session_id';
import { isAnonymous } from './session_is_anonymous';
import { isUuid } from './session_is_uuid';

export function deleteAnonymousSessions(workspace: Workspace): void {
	const root = workspace.sessions;
	try {
		for (const entry of readdirSync(root, { withFileTypes: true }))
			if (entry.isDirectory() && isUuid(entry.name) && isAnonymous(root, entry.name)) {
				deleteSessionBySessionId(entry.name, root);
				forgetRuns(entry.name);
				rmSync(sessionMemoryPath(workspace, entry.name), { force: true });
			}
	} catch {
		void 0;
	}
}
