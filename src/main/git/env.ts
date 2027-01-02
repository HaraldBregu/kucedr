import { devNull } from 'node:os';
import path from 'node:path';
import { programFolders } from '../shared/program_folders';
import { repositoryFilters } from './filters';
import type { GitKey } from './keys';

// What git runs with here. Its repository may be one an agent made or changed, so nothing the repository names is run: no hooks,
// no file monitor, no filters and, unless the user asked for it with online, no transport, which a partial clone would start by
// itself. keys: the folder's filter and hook settings; hooks set there run whatever core.hooksPath says.
export function gitEnv(keys: readonly GitKey[] = [], online = false): NodeJS.ProcessEnv {
	const hooks = new Set(keys.filter(({ key }) => key.startsWith('hook.')).map(({ key }) => key.slice(0, key.lastIndexOf('.'))));
	const settings: [string, string][] = [
		['core.hooksPath', devNull],
		['core.fsmonitor', 'false'],
		['log.showSignature', 'false'],
		['submodule.recurse', 'false'],
		// Git's own upkeep runs in processes that read settings anew, such as gc.recentObjectsHook, also ones a pull just brought.
		['gc.auto', '0'],
		['maintenance.auto', 'false'],
		...[...hooks].map((hook): [string, string] => [`${hook}.enabled`, 'false']),
		...repositoryFilters(keys).flatMap((filter): [string, string][] => [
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
		GIT_LITERAL_PATHSPECS: '1',
		GIT_NO_LAZY_FETCH: online ? '0' : '1',
		GIT_ALLOW_PROTOCOL: online ? 'https:http:ssh' : 'none',
		GIT_CONFIG_COUNT: String(settings.length),
		...Object.fromEntries(settings.flatMap(([key, value], index) => [[`GIT_CONFIG_KEY_${index}`, key], [`GIT_CONFIG_VALUE_${index}`, value]])),
	};
}
