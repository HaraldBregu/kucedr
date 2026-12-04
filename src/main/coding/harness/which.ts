import { accessSync, constants, statSync } from 'node:fs';
import path from 'node:path';

export function which(command: string, environment: Record<string, string>): string | undefined {
	const extensions =
		process.platform === 'win32' ? (environment.PATHEXT ?? '.EXE;.CMD;.BAT').split(';') : [''];
	for (const directory of (environment.PATH ?? environment.Path ?? '').split(path.delimiter)) {
		if (!directory) continue;
		for (const extension of extensions) {
			const candidate = path.join(directory, command + extension);
			try {
				accessSync(candidate, constants.X_OK);
				if (statSync(candidate).isFile()) return candidate;
			} catch {
				// Not in this directory.
			}
		}
	}
	return undefined;
}
