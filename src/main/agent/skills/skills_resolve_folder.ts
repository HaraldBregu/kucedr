import { list } from './skills_list';
import { phrase } from '../../phrase';

export function resolveSkillFolder(id: string): string {
	const skill = list().find((entry) => entry.id === id);
	if (!skill) throw new Error(phrase('skillNotFound', { id }));
	return skill.folderPath;
}
