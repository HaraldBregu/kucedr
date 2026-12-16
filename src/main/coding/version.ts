import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

export function packageVersion(name: string): string | undefined {
	try {
		const file = require.resolve
			.paths(name)
			?.map((folder) => path.join(folder, name, 'package.json'))
			.find((candidate) => existsSync(candidate));
		return file && JSON.parse(readFileSync(file, 'utf8')).version;
	} catch {
		return undefined;
	}
}
