import fs from 'node:fs';
import path from 'node:path';
import { pluginDirs } from '../../plugins/plugins_dirs';
import { isFolder } from '../../shared/is_folder';
import { SKILL_FILE } from '../skills/skills_limits';
import { skillsRoot } from '../skills/skills_root';
import { externalSources } from '../skills/skills_sources';
import { openServers } from './servers';

export function skillRoots(): string[] {
	const external = externalSources()
		.filter((entry) => entry.enabled && isFolder(entry.directory))
		.map((entry) => entry.directory);
	const linked = (directory: string): string[] => {
		try {
			return fs
				.readdirSync(directory, { withFileTypes: true })
				.filter((entry) => entry.isSymbolicLink() && fs.existsSync(path.join(directory, entry.name, SKILL_FILE)))
				.map((entry) => path.join(directory, entry.name));
		} catch {
			return [];
		}
	};
	return [
		skillsRoot,
		...pluginDirs('skills').map((entry) => entry.directory),
		...external,
		...external.flatMap(linked),
		...openServers(),
		...pluginDirs('mcp').map((entry) => entry.directory),
	];
}
