import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

export function pickedStore(): string {
	return path.join(userDataLocation(), 'settings', 'picked-files.json');
}
