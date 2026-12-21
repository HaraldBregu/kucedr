import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';
import { pendingAnonymous } from './session_pending_anonymous';

export function isAnonymous(sessionsPath: string, sessionId: string): boolean {
	if (pendingAnonymous.has(sessionId)) return true;
	try {
		const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as {
			anonymous?: unknown;
		};
		return info.anonymous === true;
	} catch {
		return false;
	}
}
