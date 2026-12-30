import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isFolder } from '../shared/is_folder';
import { realPath } from '../shared/real_path';

// The git folder a checkout shares with its repository's other worktrees, read without running git.
export function sharedGit(root: string): string | undefined {
	const own = path.join(root, '.git');
	if (isFolder(own)) return realPath(own);
	try {
		const linked = /^gitdir: (.+)$/m.exec(readFileSync(own, 'utf8'))?.[1].trim();
		return linked && realPath(path.resolve(root, linked, '..', '..'));
	} catch {
		return undefined;
	}
}
