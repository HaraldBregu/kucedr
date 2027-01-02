import { realPath } from '../../shared/real_path';
import { isPathWithin } from './permissions_path';
import { isRedirected } from './redirected';
import { skillRoots } from './skills';

export function isSkillTarget(target: string, writable: readonly string[]): boolean {
	return skillRoots().some((root) => !isRedirected(root, writable) && isPathWithin(realPath(root), realPath(target)));
}
