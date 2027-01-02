import fs from 'node:fs';
import { openFolder } from '../../shared/open_folder';
import { skillsRoot } from './skills_root';

export async function openRoot(): Promise<void> {
	fs.mkdirSync(skillsRoot, { recursive: true });
	await openFolder(skillsRoot);
}
