import { devNull } from 'node:os';
import path from 'node:path';
import { programFolders } from '../shared/program_folders';

// What git runs with here. Its repository may be one an agent made or changed, so nothing the repository names is run: no hooks,
// no file monitor, no filters and no transport, which a partial clone would start by itself.
export function gitEnv(filters: readonly string[] = []): NodeJS.ProcessEnv {
	const settings: [string, string][] = [
		['core.hooksPath', devNull],
		['core.fsmonitor', 'false'],
		['log.showSignature', 'false'],
		['submodule.recurse', 'false'],
		...filters.flatMap((filter): [string, string][] => [
			[`${filter}.clean`, ''],
			[`${filter}.smudge`, ''],
			[`${filter}.process`, ''],
			[`${filter}.required`, 'false'],
		]),
	];
	return {
		...process.env,
		PATH: [process.env.PATH, ...programFolders()].filter(Boolean).join(path.delimiter),
		GIT_OPTIONAL_LOCKS: '0',
		GIT_TERMINAL_PROMPT: '0',
		GIT_NO_LAZY_FETCH: '1',
		GIT_ALLOW_PROTOCOL: 'none',
		GIT_CONFIG_COUNT: String(settings.length),
		...Object.fromEntries(settings.flatMap(([key, value], index) => [[`GIT_CONFIG_KEY_${index}`, key], [`GIT_CONFIG_VALUE_${index}`, value]])),
	};
}
