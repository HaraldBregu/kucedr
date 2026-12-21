import path from 'node:path';
import { settingsLocation } from '../shared/settings_location';

export function pickedStore(): string {
	return path.join(settingsLocation(), 'picked-files.json');
}
