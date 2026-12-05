import { getProfile } from '../../profile';
import { IDENTITY_FILE, SOUL_FILE, USER_FILE } from './system_types';

export async function profileStatus() {
	const names = [IDENTITY_FILE, SOUL_FILE, USER_FILE] as const;
	const contents = await Promise.all(names.map((name) => getProfile(name)));
	const profiles = names.map((name, index) => [name, contents[index] ?? ''] as const);
	return {
		profiles,
		missing: profiles.filter(([, content]) => !content.trim()).map(([name]) => name),
	};
}
