import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Whether OpenCode kept its session of this id in its database, under the data folder of the environment it runs with, so
// it can open it again: it refuses to start on a session it does not have.
// ponytail: reads the database of OpenCode's releases; a preview build keeps its own, whose sessions start anew.
export function kept(id: string, environment: Readonly<Record<string, string | undefined>>): boolean {
	const data = path.join(environment.XDG_DATA_HOME || path.join(homedir(), '.local', 'share'), 'opencode');
	const name = environment.OPENCODE_DB || 'opencode.db';
	try {
		const database = new DatabaseSync(path.isAbsolute(name) ? name : path.join(data, name), { readOnly: true });
		try {
			return database.prepare('SELECT 1 FROM session WHERE id = ?').get(id) !== undefined;
		} finally {
			database.close();
		}
	} catch {
		return false;
	}
}
