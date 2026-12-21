import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { atomicWrite } from '../shared/atomic_write';
import { seal } from '../vault/seal';
import { profilePath, type ProfileFile } from './path';

export async function updateProfile(name: ProfileFile, content: string): Promise<string> {
	const file = profilePath(name);
	await mkdir(path.dirname(file), { recursive: true });
	await atomicWrite(file, seal(content.trim() + '\n'));
	return content.trim();
}
