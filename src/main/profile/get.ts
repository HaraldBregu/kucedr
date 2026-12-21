import { readFile } from 'node:fs/promises';
import { unseal } from '../vault/unseal';
import { profilePath, type ProfileFile } from './path';

export async function getProfile(name: ProfileFile): Promise<string | null> {
	try {
		return unseal(await readFile(profilePath(name))).toString('utf8').trim() || null;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		return null;
	}
}
