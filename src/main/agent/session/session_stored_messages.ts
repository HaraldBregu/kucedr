import { existsSync } from 'node:fs';
import { VaultError } from '../../vault/error';
import { readSealed } from '../../vault/read';
import type { Message } from '../types';
import { parseMessages } from './session_parse_messages';

export function* storedMessages(files: readonly (string | undefined)[]): Generator<Message[]> {
	let damaged: VaultError | undefined;
	let found = false;
	for (const file of files) {
		if (!file || !existsSync(file)) continue;
		let messages: Message[] | undefined;
		try {
			messages = parseMessages(readSealed(file));
		} catch (error) {
			if (!(error instanceof VaultError && error.damaged)) throw error;
			damaged ??= error;
		}
		if (!messages) continue;
		found = true;
		yield messages;
	}
	if (damaged && !found) throw damaged;
}
