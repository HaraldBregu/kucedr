import { sessionPath } from './session_session_path';
import { sessionFolderName } from './session_session_folder_name';
import { SESSION_MESSAGES_BACKUP_FILE } from './session_types';

export function messagesBackupFile(sessionsPath: string, sessionId: string): string {
	return sessionPath(sessionsPath, sessionFolderName(sessionId), SESSION_MESSAGES_BACKUP_FILE);
}
