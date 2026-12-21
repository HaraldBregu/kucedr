import path from 'node:path';
import type { HostRun } from '../host/protocol';

// True when a read tool's input, at any depth, names a path inside one of the run's hidden folders.
// ponytail: only paths the tool is given are checked, and without following links; a search
// from a parent folder skips them as dot-folders.
export function hidden(run: HostRun, input: unknown): boolean {
	if (typeof input === 'string')
		return run.hidden.some((folder) => {
			const relative = path.relative(folder, path.resolve(run.cwd, input));
			return !relative.startsWith('..') && !path.isAbsolute(relative);
		});
	return typeof input === 'object' && input !== null && Object.values(input).some((value) => hidden(run, value));
}
