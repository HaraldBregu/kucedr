import path from 'node:path';
import { realPath } from '../../shared/real_path';
import { skillRoots } from './skills';

export function sharedSkills(): string[] {
	return skillRoots().filter((root) => realPath(root) === path.resolve(root));
}
