import { readdirSync } from 'node:fs';
import { deleteSessionBySessionId } from './session_delete_session_by_session_id';
import { isAnonymous } from './session_is_anonymous';
import { isUuid } from './session_is_uuid';

export function deleteAnonymousSessions(root: string): void {
	try {
		for (const entry of readdirSync(root, { withFileTypes: true }))
			if (entry.isDirectory() && isUuid(entry.name) && isAnonymous(root, entry.name))
				deleteSessionBySessionId(entry.name, root);
	} catch {
		void 0;
	}
}
