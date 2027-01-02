import fs from 'node:fs';
import { readSkill } from './skills_read';
import { list } from './skills_list';
import type { SkillDeleteResult } from '../../../shared/skills_types';
import { pluginOwner } from '../../plugins/plugins_owner';
import { phrase } from '../../phrase';

export function deleteSkill(id: string): SkillDeleteResult {
	const skill = list().find((entry) => entry.id === id);
	if (!skill) throw new Error(phrase('skillNotFound', { id }));
	if (skill.source !== 'user' && skill.source !== 'plugin')
		throw new Error(phrase('skillReadFrom', { folderPath: skill.folderPath }));
	const folder = skill.folderPath;
	const plugin = pluginOwner(folder);
	if (plugin)
		throw new Error(
			phrase('skillFromPlugin', { name: plugin.name })
		);
	const name = readSkill(folder, id)?.name ?? id;
	fs.rmSync(folder, { recursive: true, force: true });
	return { id, name, deleted: true };
}
