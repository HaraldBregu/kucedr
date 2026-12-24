import { lstatSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

export function removeOutputs(chatId?: string): void {
	const folder = path.join(userDataLocation(), 'sandbox');
	const prefix = chatId === undefined ? 'bash-' : `bash-${chatId}-`;
	const warn = (error: unknown): void =>
		console.warn('[Runs]', 'The full output of earlier commands could not be removed.', error);
	try {
		if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return;
		for (const name of readdirSync(folder)) {
			if (!name.startsWith(prefix) || !name.endsWith('.log')) continue;
			try {
				rmSync(path.join(folder, name), { recursive: true, force: true });
			} catch (error) {
				warn(error);
			}
		}
	} catch (error) {
		warn(error);
	}
}
