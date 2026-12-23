import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const APPROVES = /approval_mode\s*=/;

// Whether Codex finds rules for commands, or tools allowed for good, in the folder or in those above it up to its repository's own.
export function ruled(folder: string): boolean {
	const folders = [folder];
	while (!existsSync(path.join(folders[0], '.git')) && path.dirname(folders[0]) !== folders[0]) folders.unshift(path.dirname(folders[0]));
	return (existsSync(path.join(folders[0], '.git')) ? folders : [folder]).some((at) => {
		if (existsSync(path.join(at, '.codex', 'rules'))) return true;
		try {
			return APPROVES.test(readFileSync(path.join(at, '.codex', 'config.toml'), 'utf8'));
		} catch {
			return false;
		}
	});
}
