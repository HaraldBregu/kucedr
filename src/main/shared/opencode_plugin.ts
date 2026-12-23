import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

// ponytail: settings are searched as text, so any "plugin" key in them counts.
export function opencodeFolderPlugin(folder: string): string | undefined {
	const scripts = (at: string): string[] => {
		try {
			return readdirSync(at)
				.filter((name) => /\.[jt]s$/i.test(name))
				.map((name) => path.join(at, name));
		} catch {
			return [];
		}
	};
	const names = (file: string): boolean => {
		try {
			return /"plugins?"|\\u/.test(readFileSync(file, 'utf8'));
		} catch {
			return false;
		}
	};
	for (let at = folder; at !== homedir() && at !== path.dirname(at); at = path.dirname(at)) {
		const own = path.join(at, '.opencode');
		const found =
			[...scripts(path.join(own, 'plugin')), ...scripts(path.join(own, 'plugins'))][0] ??
			[at, own].flatMap((place) => ['opencode.json', 'opencode.jsonc'].map((name) => path.join(place, name))).find(names);
		if (found) return found;
		if (existsSync(path.join(at, '.git'))) return undefined;
	}
	return undefined;
}
