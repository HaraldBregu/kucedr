import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

// Whether Claude Code kept its session of this id on disk, one file per session under projects in its folder config, so it can resume it.
export function saved(id: string, config: string): boolean {
	try {
		const projects = path.join(config, 'projects');
		return readdirSync(projects).some((folder) => existsSync(path.join(projects, folder, `${id}.jsonl`)));
	} catch {
		return false;
	}
}
