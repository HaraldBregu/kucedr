import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

// Whether the coding agent kept its session of this id on disk, so its program can resume it: Claude Code keeps one file per
// session under projects, Codex under sessions. Codex keeps none of a session it was stopped in before it could write it.
// ponytail: reads CLAUDE_CONFIG_DIR and CODEX_HOME from the app's own environment, not the login shell's.
export function saved(program: 'claude' | 'codex', id: string): boolean {
	try {
		if (program === 'claude') {
			const projects = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude'), 'projects');
			return readdirSync(projects).some((folder) => existsSync(path.join(projects, folder, `${id}.jsonl`)));
		}
		const sessions = path.join(process.env.CODEX_HOME ?? path.join(homedir(), '.codex'), 'sessions');
		return readdirSync(sessions, { recursive: true, encoding: 'utf8' }).some((file) => file.endsWith(`-${id}.jsonl`));
	} catch {
		return false;
	}
}
