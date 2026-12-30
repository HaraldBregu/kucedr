import { existsSync } from 'node:fs';
import path from 'node:path';
import { debugAppPaths } from './app_debug_paths';

export function debugAppDirectory(id: string): string | undefined {
	return debugAppPaths().find(
		(directory) =>
			path.basename(directory) === id &&
			['manifest.json', 'package.json'].some((file) => existsSync(path.join(directory, file)))
	);
}
