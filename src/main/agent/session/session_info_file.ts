import { sessionPath } from './session_session_path';
import { sessionFolderName } from './session_session_folder_name';
import { SESSION_INFO_FILE } from './session_types';

export function infoFile(sessionsPath: string, sessionId: string): string {
	return sessionPath(sessionsPath, sessionFolderName(sessionId), SESSION_INFO_FILE);
}
