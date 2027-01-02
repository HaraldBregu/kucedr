import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

// The launch of a bot's terminal keeps its hook token, for curl (header) and for the app's tools (json), and the prompt of Claude Code,
// Pi and OpenCode (md) in files only this user can read.
export function launchFile(id: string, kind: 'header' | 'json' | 'md'): string {
	return path.join(userDataLocation(), 'terminal', `${id}.${kind}`);
}
