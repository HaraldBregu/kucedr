import fs from 'node:fs';
import { readSkill } from './skills_read';
import { list } from './skills_list';
import type { SkillDeleteResult } from '../../../shared/skills_types';
import { pluginOwner } from '../../plugins/plugins_owner';

export function deleteSkill(id: string): SkillDeleteResult {
	const skill = list().find((entry) => entry.id === id);
	if (!skill) throw new Error(`Skill "${id}" not found.`);
	if (skill.source !== 'user' && skill.source !== 'plugin')
		throw new Error(`This skill is read from ${skill.folderPath}. Switch the source off or remove it there.`);
	const folder = skill.folderPath;
	const plugin = pluginOwner(folder);
	if (plugin)
		throw new Error(
			`This skill comes from the ${plugin.name} plugin. Disable or remove the plugin instead.`
		);
	const name = readSkill(folder, id)?.name ?? id;
	fs.rmSync(folder, { recursive: true, force: true });
	return { id, name, deleted: true };
}
