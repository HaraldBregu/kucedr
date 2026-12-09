import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

function manifest(name: string): string {
	try {
		return require.resolve(`${name}/package.json`);
	} catch {
		let directory = path.dirname(require.resolve(name));
		while (JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8')).name !== name)
			directory = path.dirname(directory);
		return path.join(directory, 'package.json');
	}
}

export function packageVersion(name: string): string | undefined {
	try {
		return JSON.parse(readFileSync(manifest(name), 'utf8')).version;
	} catch {
		return undefined;
	}
}
