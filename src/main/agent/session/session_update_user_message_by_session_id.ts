import { messagesBackupFile } from './session_messages_backup_file';
import { messagesFile } from './session_messages_file';
import { storedMessages } from './session_stored_messages';
import { writeMessagesFile } from './session_write_messages';
import type { SessionCoordinator } from './coordinator';
import { replaceUserText } from './session_replace_user_text';
import { storeTitle } from './session_store_title';

export function updateUserMessageBySessionId(
	sessionId: string,
	root: string,
	userOffsetFromEnd: number,
	content: string | undefined,
	coordinator?: SessionCoordinator
): boolean {
	const filePath = messagesFile(root, sessionId);
	const backupPath = messagesBackupFile(root, sessionId);

	for (const messages of storedMessages([filePath, backupPath])) {
		let remaining = userOffsetFromEnd;
		for (let index = messages.length - 1; index >= 0; index -= 1) {
			const message = messages[index];
			if (message.role !== 'user') continue;
			if (typeof message.content !== 'string' && message.content.every((block) => block.internal === true))
				continue;
			if (remaining > 0) {
				remaining -= 1;
				continue;
			}

			coordinator?.invalidate(filePath);
			messages.splice(index, messages.length - index, {
				...message,
				content: content === undefined ? message.content : replaceUserText(message.content, content),
				followUp: undefined,
			});
			writeMessagesFile(filePath, backupPath, `${JSON.stringify(messages, null, '\t')}\n`);
			storeTitle(root, sessionId, messages);
			return true;
		}
	}

	return false;
}
