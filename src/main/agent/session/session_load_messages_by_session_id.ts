import { existsSync } from 'node:fs';
import type { Message } from '../types';
import { isUuid } from './session_is_uuid';
import { legacyFilePath } from './session_legacy_file_path';
import { messagesBackupFile } from './session_messages_backup_file';
import { messagesFile } from './session_messages_file';
import { hydrateAttachments } from './session_hydrate_attachments';
import { storedMessages } from './session_stored_messages';

export function loadMessagesBySessionId(
	sessionId: string,
	root?: string,
	hydrate = true
): Message[] {
	if (!root) return [];
	const currentPath = isUuid(sessionId) ? messagesFile(root, sessionId) : undefined;
	const backupPath = isUuid(sessionId) ? messagesBackupFile(root, sessionId) : undefined;
	const filePath =
		currentPath && (existsSync(currentPath) || (backupPath && existsSync(backupPath)))
			? currentPath
			: legacyFilePath(root, sessionId);
	for (const messages of storedMessages([filePath, filePath === currentPath ? backupPath : undefined]))
		return isUuid(sessionId) && hydrate ? hydrateAttachments(messages, root, sessionId) : messages;
	return [];
}
