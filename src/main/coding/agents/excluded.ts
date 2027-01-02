import { samePathOrWithin } from '../../agent/permissions/same_path_or_within';
import type { HostRun } from '../host/protocol';
import { named } from './named';

export const EXCLUDED = 'The user excluded that folder from this workspace. Leave it alone, with commands too, and say in your reply what was not done.';

// True when a tool's input names a path inside a folder the workspace excludes. Only a value under a key that names a path
// counts: a search pattern or new contents may hold the same words.
// ponytail: a command is not read; the agent's own sandbox or rules close it where it has them.
export function excluded(run: HostRun, input: unknown, path = false): boolean {
	const folders = run.excluded ?? [];
	if (!folders.length) return false;
	if (typeof input === 'string') return path && folders.some((folder) => samePathOrWithin(named(run.cwd, input), folder));
	if (typeof input !== 'object' || input === null) return false;
	return Object.entries(input).some(([key, value]) => excluded(run, value, Array.isArray(input) ? path : /path|file|dir|folder/i.test(key)));
}
