import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const APPROVES = /approval_mode\s*=/;

// The folders in which Codex finds rules for commands or tools allowed for good, from the repository's own down to this one.
export function ruled(folder: string): string[] {
	const folders = [folder];
	while (!existsSync(path.join(folders[0], '.git')) && path.dirname(folders[0]) !== folders[0]) folders.unshift(path.dirname(folders[0]));
	return (existsSync(path.join(folders[0], '.git')) ? folders : [folder]).filter((at) => {
		if (existsSync(path.join(at, '.codex', 'rules'))) return true;
		try {
			return APPROVES.test(readFileSync(path.join(at, '.codex', 'config.toml'), 'utf8'));
		} catch {
			return false;
		}
	});
}
