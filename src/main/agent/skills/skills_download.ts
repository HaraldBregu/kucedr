import fs from 'node:fs';
import path from 'node:path';
import type { SkillDownloadResult } from '../../../shared/skills_types';
import { readSkill } from './skills_read';
import { resolveSkillFolder } from './skills_resolve_folder';
import { pickDirectories } from './skills_pick_directories';
import { phrase } from '../../phrase';

export async function downloadSkill(id: string): Promise<SkillDownloadResult | undefined> {
	const folder = resolveSkillFolder(id);
	if (!fs.existsSync(folder)) throw new Error(phrase('skillNotFound', { id }));
	const targets = await pickDirectories({
		title: phrase('skillDownloadTitle'),
		properties: ['openDirectory', 'createDirectory'],
	});
	if (!targets) return undefined;
	const destination = path.join(targets[0], path.basename(folder));
	if (fs.existsSync(destination)) throw new Error(phrase('destinationExists', { destination }));
	fs.cpSync(folder, destination, { recursive: true, dereference: true });
	return { id, destinationPath: destination, name: readSkill(folder, id)?.name };
}
