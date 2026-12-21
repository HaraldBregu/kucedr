import { samePathOrWithin } from './same_path_or_within';
import { skillRoots } from './skills';

export function isSkillTarget(target: string): boolean {
	return skillRoots().some((root) => samePathOrWithin(target, root));
}
