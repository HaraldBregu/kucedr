import { lstatSync, readdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

export function removeOutputs(chatId?: string): void {
	const folder = path.join(userDataLocation(), 'sandbox');
	const warn = (error: unknown): void =>
		console.warn('[Runs]', 'What earlier commands left could not be removed.', error);
	try {
		if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return;
		for (const name of readdirSync(folder)) {
			if (chatId !== undefined && !(name.startsWith(`bash-${chatId}-`) && name.endsWith('.log'))) continue;
			void rm(path.join(folder, name), { recursive: true, force: true }).catch(warn);
		}
	} catch (error) {
		warn(error);
	}
}
