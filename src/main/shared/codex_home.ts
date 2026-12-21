import { homedir } from 'node:os';
import path from 'node:path';

// Codex keeps its sign-in and sessions under CODEX_HOME, else ~/.codex.
export function codexHome(home = process.env.CODEX_HOME): string {
	return home || path.join(homedir(), '.codex');
}
