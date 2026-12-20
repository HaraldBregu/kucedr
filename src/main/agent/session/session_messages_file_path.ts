import { SESSION_MESSAGES_FILE, type SessionState } from './session_types';
import { sessionPath } from './session_session_path';

export function messagesFilePath(state: SessionState): string {
	return sessionPath(state.sessionsPath, state.folderName, SESSION_MESSAGES_FILE);
}
