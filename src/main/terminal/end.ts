import { rmSync } from 'node:fs';
import { launchFile } from './launch';
import { hits, hooks, runners } from '../tasks/tasks_hook_state';

// What ends a bot chat's launch once its program is gone: its hooks, the files with its token and its prompt, then closed with
// the program's exit code.
export function endLaunch(id: string, closed: (code?: number) => void): (code?: number) => void {
	return (code) => {
		hooks.delete(id);
		runners.delete(id);
		hits.delete(id);
		rmSync(launchFile(id, 'header'), { force: true });
		rmSync(launchFile(id, 'md'), { force: true });
		closed(code);
	};
}
