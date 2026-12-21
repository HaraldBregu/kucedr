import path from 'node:path';
import { settingsLocation } from '../shared/settings_location';

export function workspacesFile(): string {
	return path.join(settingsLocation(), 'workspaces.json');
}
