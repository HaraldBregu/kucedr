import path from 'node:path';
import { userDataLocation } from './user_data_location';

export function settingsLocation(): string {
	return path.join(userDataLocation(), 'settings');
}
