import { execFileSync } from 'node:child_process';

export function git(folder, ...args) {
	return execFileSync('git', ['-C', folder, ...args], {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
		maxBuffer: 256 * 1024 * 1024,
	}).trim();
}
