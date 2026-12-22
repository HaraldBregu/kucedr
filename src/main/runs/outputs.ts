import { lstatSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

export function removeOutputs(chatId?: string): void {
	const folder = path.join(userDataLocation(), 'sandbox');
	const prefix = chatId === undefined ? 'bash-' : `bash-${chatId}-`;
	try {
		if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return;
		for (const name of readdirSync(folder))
			if (name.startsWith(prefix) && name.endsWith('.log'))
				rmSync(path.join(folder, name), { recursive: true, force: true });
	} catch (error) {
		console.warn('[Runs]', 'The full output of earlier commands could not be removed.', error);
	}
}
