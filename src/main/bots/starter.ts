import { infoFile } from '../agent/session/session_info_file';
import { readSealed } from '../vault/read';
import { delegatedSessions } from './delegated';

// Who started a bot chat when it was not the user, from the chat's info.json or, before the chat exists, its start marker.
export function sessionStarter(sessionsPath: string, sessionId: string): string | undefined {
	try {
		const info = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as { delegatedBy?: unknown };
		return typeof info.delegatedBy === 'string' ? info.delegatedBy : undefined;
	} catch {
		return delegatedSessions.get(sessionId);
	}
}
