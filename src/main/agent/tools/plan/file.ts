import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Workspace } from '../../../workspaces/types';

export function journalFile(workspace: Workspace, id: string): { file: string; local: string } {
	const local = path.join(workspace.root, 'plans', workspace.id, `${id}.jsonl`);
	const saved = existsSync(path.join(workspace.files, 'plans', `${id}.md`));
	return { local, file: saved ? path.join(workspace.files, 'plans', `${id}.jsonl`) : local };
}
