import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

// Whether Claude Code kept its session of this id on disk, one file per session under projects, so it can resume it.
// ponytail: reads CLAUDE_CONFIG_DIR from the app's own environment, not the login shell's.
export function saved(id: string): boolean {
	try {
		const projects = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude'), 'projects');
		return readdirSync(projects).some((folder) => existsSync(path.join(projects, folder, `${id}.jsonl`)));
	} catch {
		return false;
	}
}
