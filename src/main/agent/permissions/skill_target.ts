import { isRedirected } from './redirected';
import { samePathOrWithin } from './same_path_or_within';
import { skillRoots } from './skills';

export function isSkillTarget(target: string, writable: readonly string[]): boolean {
	return skillRoots().some((root) => !isRedirected(root, writable) && samePathOrWithin(target, root));
}
