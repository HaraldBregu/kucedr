import { samePathOrWithin } from '../../agent/permissions/same_path_or_within';
import type { HostRun } from '../host/protocol';
import { named } from './named';

// True when a read tool's input, at any depth, names a path inside one of the run's hidden folders.
export function hidden(run: HostRun, input: unknown): boolean {
	if (typeof input === 'string') {
		const target = named(run.cwd, input);
		return run.hidden.some((folder) => samePathOrWithin(target, folder));
	}
	if (typeof input !== 'object' || input === null) return false;
	const { pattern, path: from } = input as Record<string, unknown>;
	if (typeof pattern === 'string') {
		const start = named(run.cwd, typeof from === 'string' ? from : '.');
		if (run.hidden.some((folder) => samePathOrWithin(folder, start))) return true;
	}
	return Object.values(input).some((value) => hidden(run, value));
}
