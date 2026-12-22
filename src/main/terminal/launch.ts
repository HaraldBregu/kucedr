import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

// A terminal bot's launch keeps its hook token, for curl (header) and for the app's tools (json), and OpenCode instructions (md) in
// files only this user can read.
export function launchFile(id: string, kind: 'header' | 'json' | 'md'): string {
	return path.join(userDataLocation(), 'terminal', `${id}.${kind}`);
}
