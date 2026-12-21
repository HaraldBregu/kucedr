import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

export type ProfileFile = 'IDENTITY.md' | 'SOUL.md' | 'USER.md';

export function profilePath(name: ProfileFile): string {
	return path.join(userDataLocation(), 'system', name);
}
