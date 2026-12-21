import path from 'node:path';
import { settingsLocation } from '../shared/settings_location';

export function workspaceImages(): string {
	return path.join(settingsLocation(), 'images');
}
