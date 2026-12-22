import { messagesBackupFile } from './session_messages_backup_file';
import { messagesFile } from './session_messages_file';
import { storedMessages } from './session_stored_messages';
import { writeMessagesFile } from './session_write_messages';
import type { SessionCoordinator } from './coordinator';

export function rateMessageBySessionId(
	sessionId: string,
	root: string,
	runId: string,
	rating: 'good' | 'bad' | null,
	coordinator?: SessionCoordinator
): boolean {
	const filePath = messagesFile(root, sessionId);
	const backupPath = messagesBackupFile(root, sessionId);

	for (const messages of storedMessages([filePath, backupPath])) {
		for (let index = messages.length - 1; index >= 0; index -= 1) {
			const message = messages[index];
			if (message.role !== 'assistant' || message.runId !== runId) continue;

			coordinator?.invalidate(filePath);
			messages[index] = { ...message, rating: rating ?? undefined };
			writeMessagesFile(filePath, backupPath, `${JSON.stringify(messages, null, '\t')}\n`);
			return true;
		}
	}

	return false;
}
