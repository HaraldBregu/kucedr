import { readdirSync, statSync } from 'node:fs';
import { isUuid } from '../agent/session/session_is_uuid';
import { loadMessagesBySessionId } from '../agent/session/session_load_messages_by_session_id';
import { messagesFile } from '../agent/session/session_messages_file';
import { VaultError } from '../vault/error';
import { messageFiles } from './files';

const known = new Map<string, { at: number; files: string[] }>();

export function sharedFiles(files: readonly string[], sessionId: string, root: string): string[] {
	const found = new Set<string>();
	for (const { name } of readdirSync(root, { withFileTypes: true })) {
		if (name === sessionId || !isUuid(name)) continue;
		if (found.size === files.length) break;
		const at = statSync(messagesFile(root, name), { throwIfNoEntry: false })?.mtimeMs ?? 0;
		let chat = known.get(name);
		if (chat?.at !== at) {
			chat = { at, files: [] };
			try {
				chat.files = messageFiles(loadMessagesBySessionId(name, root, false));
			} catch (error) {
				if (!(error instanceof VaultError && error.damaged)) throw error;
			}
			known.set(name, chat);
		}
		for (const file of chat.files) if (files.includes(file)) found.add(file);
	}
	return [...found];
}
