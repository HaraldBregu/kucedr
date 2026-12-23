import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

// How Pi opens the session of a bot's chat in a folder: by its id, which makes it the first time. Pi keeps its sessions per folder
// and would start an empty one after the bot's folder changed, so there it gets a copy of what was said last under that id.
export function piSession(id: string, folder: string, environment: Readonly<Record<string, string | undefined>>): string[] {
	const own = ['--session-id', id];
	try {
		const root = environment.PI_CODING_AGENT_SESSION_DIR || path.join(environment.PI_CODING_AGENT_DIR || path.join(homedir(), '.pi', 'agent'), 'sessions');
		const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
			.filter((name) => name.endsWith(`_${id}.jsonl`))
			.map((name) => path.join(root, name))
			.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
		const here = realpathSync.native(folder);
		const local = files.map((file) => (JSON.parse(readFileSync(file, 'utf8').split('\n', 1)[0]) as { cwd?: string }).cwd === here);
		if (!files.length || local[0]) return own;
		return ['--fork', files[0], ...(local.includes(true) ? [] : own)];
	} catch {
		return own;
	}
}
