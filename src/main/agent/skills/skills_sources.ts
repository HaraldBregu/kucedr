import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SKILL_EXTERNAL_SOURCES, type SkillSourceInfo } from '../../../shared/skills_types';
import { SKILL_FILE } from './skills_limits';
import { skillSourcesStore } from './skills_sources_store';

export function externalSources(): SkillSourceInfo[] {
	const enabled = new Set(skillSourcesStore.get('enabled'));
	return SKILL_EXTERNAL_SOURCES.map(({ id, name, folder }) => {
		const directory = path.join(os.homedir(), folder);
		let count: number;
		try {
			count = fs
				.readdirSync(directory)
				.filter((entry) => fs.existsSync(path.join(directory, entry, SKILL_FILE))).length;
		} catch {
			count = 0;
		}
		return { id, name, directory, enabled: enabled.has(id), count };
	});
}
