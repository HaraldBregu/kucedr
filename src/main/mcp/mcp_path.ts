import path from 'node:path';
import { programFolders } from '../shared/program_folders';

let readShellPath: (() => Promise<string | undefined>) | undefined;

export function setMcpShellPath(read: () => Promise<string | undefined>): void {
	readShellPath = read;
}

/** The PATH of the user's terminal: an app opened from Finder or the Dock has a bare one without node or npx. */
export async function mcpPath(): Promise<string> {
	const shell = (await readShellPath?.()) ?? process.env.PATH ?? '';
	return [...new Set([...shell.split(path.delimiter), ...programFolders()])].filter(Boolean).join(path.delimiter);
}
