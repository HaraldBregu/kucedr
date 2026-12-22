import { cpSync, existsSync, mkdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { BrowserWindow, dialog, type MessageBoxOptions } from 'electron';
import { writeFileAtomic } from '../browser/write';
import { userDataLocation } from '../shared/user_data_location';
import { covers } from './covers';
import { flush } from './flush';
import { restoreHold } from './restore_hold';
import { same } from './same';
import { settleHold } from './settle';
import { sync } from './sync';

// Folders whose files can run on this computer: plugin code and scripts, connector (MCP) servers
// and their commands, and skills.
export const CODE: Record<string, string> = { plugins: 'plugins', mcp: 'connector servers', skills: 'skills' };

// Restore must not bring code that runs before the user agrees. The script writes the restored files
// of the code folders into `held.path` instead, and they are used only if the user chooses it. For a
// script that does not create that folder, the code folders are copied aside first and any the restore
// changed are swapped back at once.
// ponytail: copies the code folders on every restore; fine at their usual size.
export async function holdRestoredCode<T>(
	restore: (held: { path: string; folders: string[] }) => Promise<T>
): Promise<T> {
	const data = userDataLocation();
	const hold = restoreHold();
	const held = { path: path.join(hold, 'held'), folders: Object.keys(CODE) };
	const before = (name: string): string => path.join(hold, 'before', name);
	const restored = (name: string): string => path.join(hold, 'restored', name);
	const mark = (marker: string, folder: string, names: string[]): void => {
		flush(path.join(hold, folder));
		writeFileAtomic(path.join(hold, marker), JSON.stringify(names));
		sync(hold);
	};
	settleHold(Object.keys(CODE));
	mkdirSync(path.join(hold, 'before'), { recursive: true });
	mkdirSync(path.join(hold, 'restored'), { recursive: true });
	const existing = Object.keys(CODE).filter((name) => existsSync(path.join(data, name)));
	for (const name of existing)
		cpSync(path.join(data, name), before(name), { recursive: true, verbatimSymlinks: true });
	mark('ready', 'before', existing);
	try {
		return await restore(held);
	} finally {
		const apart = existsSync(held.path);
		const changed = held.folders.filter((name) =>
			apart
				? !covers(path.join(data, name), path.join(held.path, name))
				: !same(path.join(data, name), before(name))
		);
		for (const name of apart ? [] : changed) {
			const live = path.join(data, name);
			if (existsSync(live)) renameSync(live, restored(name));
			if (existsSync(before(name))) renameSync(before(name), live);
		}
		rmSync(path.join(hold, 'ready'), { force: true });
		if (changed.length) {
			const options: MessageBoxOptions = {
				type: 'warning',
				buttons: ['Keep this computer’s', 'Use restored'],
				cancelId: 0,
				defaultId: 0,
				noLink: true,
				message: `The backup has different ${changed.map((name) => CODE[name]).join(', ')}.`,
				detail:
					'They can run code on this computer, so they stay off until you choose. Use the restored ones only if you made this backup yourself.',
			};
			const window = BrowserWindow.getFocusedWindow();
			const { response } = await (window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options));
			if (response === 1) {
				for (const name of apart ? changed : []) {
					const live = path.join(data, name);
					cpSync(path.join(held.path, name), restored(name), { recursive: true });
					if (existsSync(live))
						cpSync(realpathSync(live), restored(name), { recursive: true, verbatimSymlinks: true, force: false });
				}
				mark('use', 'restored', changed);
			}
		}
		settleHold(Object.keys(CODE));
	}
}
