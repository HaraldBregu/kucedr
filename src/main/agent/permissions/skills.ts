import fs from 'node:fs';
import path from 'node:path';
import { pluginDirs } from '../../plugins/plugins_dirs';
import { SKILL_FILE } from '../skills/skills_limits';
import { skillsRoot } from '../skills/skills_root';
import { externalSources } from '../skills/skills_sources';

export function skillRoots(): string[] {
	const external = externalSources()
		.filter((entry) => entry.enabled && fs.statSync(entry.directory, { throwIfNoEntry: false })?.isDirectory())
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
	return [skillsRoot, ...pluginDirs('skills').map((entry) => entry.directory), ...external, ...external.flatMap(linked)];
}
