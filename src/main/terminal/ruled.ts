import { existsSync } from 'node:fs';
import path from 'node:path';

// Whether Codex finds rules for commands in the folder or in those above it up to its repository's own.
export function ruled(folder: string): boolean {
	const folders = [folder];
	while (!existsSync(path.join(folders[0], '.git')) && path.dirname(folders[0]) !== folders[0]) folders.unshift(path.dirname(folders[0]));
	return (existsSync(path.join(folders[0], '.git')) ? folders : [folder]).some((at) => existsSync(path.join(at, '.codex', 'rules')));
}
