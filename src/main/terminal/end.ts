import { rmSync } from 'node:fs';
import { launchFile } from './launch';
import { hits, hooks, runners } from '../tasks/tasks_hook_state';

// What ends a bot chat's launch once its program is gone: its hooks, the files with its token and its prompt, then closed with
// the program's exit code and, when it failed, the end of what it printed.
export function endLaunch(id: string, closed: (code?: number, last?: string) => void): (code?: number, last?: string) => void {
	return (code, last) => {
		hooks.delete(id);
		runners.delete(id);
		hits.delete(id);
		for (const kind of ['header', 'json', 'md'] as const) rmSync(launchFile(id, kind), { force: true });
		closed(code, last);
	};
}
