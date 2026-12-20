import { rmSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';
import { hits, hooks, runners } from '../tasks/tasks_hook_state';

// What ends a bot chat's launch once its program is gone: its hooks, the files with its token and its prompt, then closed with
// the program's exit code.
export function endLaunch(id: string, closed: (code?: number) => void): (code?: number) => void {
	return (code) => {
		hooks.delete(id);
		runners.delete(id);
		hits.delete(id);
		rmSync(path.join(userDataLocation(), 'terminal', `${id}.header`), { force: true });
		rmSync(path.join(userDataLocation(), 'terminal', `${id}.md`), { force: true });
		closed(code);
	};
}
