import path from 'node:path';
import { settingsLocation } from '../../shared/settings_location';

// Every workspace's board, sealed like the chats.
export function boardFile(): string {
	return path.join(settingsLocation(), 'board.json');
}
