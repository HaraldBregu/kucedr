import { homedir } from 'node:os';
import path from 'node:path';

// Cline keeps its sessions under the folders that the environment it runs with names, else in ~/.cline.
export function clineSessions(environment: Readonly<Record<string, string | undefined>> = process.env): string {
	const { CLINE_SESSION_DATA_DIR: sessions, CLINE_DATA_DIR: data, CLINE_DIR: folder } = environment;
	return sessions || path.join(data || path.join(folder || path.join(homedir(), '.cline'), 'data'), 'sessions');
}
