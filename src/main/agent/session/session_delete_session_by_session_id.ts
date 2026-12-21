import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { attachmentsFolder } from '../../attachments/folder';
import { releaseAttachments } from '../../attachments/release';
import { messagesFile } from './session_messages_file';
import { isUuid } from './session_is_uuid';
import { legacyFilePath } from './session_legacy_file_path';
import { loadMessagesBySessionId } from './session_load_messages_by_session_id';
import { sessionFolderName } from './session_session_folder_name';
import { sessionPath } from './session_session_path';
import type { SessionCoordinator } from './coordinator';

export function deleteSessionBySessionId(
	sessionId: string,
	root: string,
	coordinator?: SessionCoordinator
): void {
	if (isUuid(sessionId)) coordinator?.invalidate(messagesFile(root, sessionId));
	try {
		releaseAttachments(loadMessagesBySessionId(sessionId, root, false));
	} catch {
		void 0;
	}
	if (isUuid(sessionId)) {
		const folderPath = sessionPath(root, sessionFolderName(sessionId));
		if (existsSync(folderPath)) rmSync(folderPath, { recursive: true, force: true });
		rmSync(path.join(attachmentsFolder(), sessionId), { recursive: true, force: true });
	}
	const legacyPath = legacyFilePath(root, sessionId);
	if (existsSync(legacyPath)) rmSync(legacyPath, { force: true });
}
