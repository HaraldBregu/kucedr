import { homedir } from 'node:os';
import path from 'node:path';

// OpenCode keeps its sign-ins and sessions under the XDG data folder of the environment it runs with.
export function opencodeData(environment: Readonly<Record<string, string | undefined>> = process.env): string {
	return path.join(environment.XDG_DATA_HOME || path.join(homedir(), '.local', 'share'), 'opencode');
}
