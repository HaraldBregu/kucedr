import fs from 'node:fs';
import path from 'node:path';
import { pluginDirs } from '../../plugins/plugins_dirs';
import { SKILL_FILE } from '../skills/skills_limits';
import { skillsRoot } from '../skills/skills_root';
import { externalSources } from '../skills/skills_sources';
import { samePathOrWithin } from './same_path_or_within';

export function isSkillTarget(target: string): boolean {
	const external = externalSources()
		.filter((entry) => entry.enabled && fs.existsSync(entry.directory))
		.map((entry) => entry.directory);
	return [
		skillsRoot,
		...pluginDirs('skills').map((entry) => entry.directory),
		...external,
		// Another harness links its skills in from elsewhere, so each linked skill is a root of its own.
		...external.flatMap((directory) =>
			fs
				.readdirSync(directory, { withFileTypes: true })
				.filter((entry) => entry.isSymbolicLink() && fs.existsSync(path.join(directory, entry.name, SKILL_FILE)))
				.map((entry) => path.join(directory, entry.name))
		),
	].some((root) => samePathOrWithin(target, root));
}
