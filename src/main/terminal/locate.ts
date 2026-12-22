import { stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import type { TerminalPlace } from '../../shared/terminal';

// Which of the paths, taken from cwd with ~ for the home folder, exist, and null for the others. A path on a Windows network
// share is left out, as looking for it would already sign in to its server.
export function locate(cwd: string, paths: readonly string[]): Promise<(TerminalPlace | null)[]> {
	return Promise.all(
		paths.map(async (item) => {
			const full = path.resolve(cwd, item.replace(/^~(?=[\\/]|$)/, homedir()));
			if (full.startsWith('\\\\')) return null;
			return stat(full).then(
				(info) => ({ path: full, folder: info.isDirectory() }),
				() => null
			);
		})
	);
}
