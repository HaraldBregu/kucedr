import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

// The project's AGENTS.md, or else CLAUDE.md, of every folder from the session's up to the home folder, as OpenCode reads
// them; where it reads no project settings, it is told where they are.
export function opencodeInstructions(cwd: string): string[] {
	const files: string[] = [];
	for (let folder = cwd; folder !== homedir() && folder !== path.dirname(folder); folder = path.dirname(folder)) {
		const file = ['AGENTS.md', 'CLAUDE.md'].map((name) => path.join(folder, name)).find((candidate) => existsSync(candidate));
		if (file) files.push(file);
	}
	return files;
}
