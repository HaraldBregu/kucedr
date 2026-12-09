import { currentWorkspace } from './current';
import { workspaceScope } from './scope';

export function relocate<T>(files: string | undefined, run: () => T): T {
	return files === undefined ? run() : workspaceScope.run({ ...currentWorkspace(), files }, run);
}
