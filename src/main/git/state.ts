import path from 'node:path';
import type { GitRepository } from '../../shared/git';
import { realPath } from '../shared/real_path';
import { gitBranches } from './branches';
import { gitCommits } from './commits';
import { canGoOnline } from './online';
import { gitRemote } from './remote';
import { gitRoot } from './root';
import { git } from './run';
import { gitStatus } from './status';
import { gitTrees } from './trees';

export async function gitState(folder: string): Promise<GitRepository | undefined> {
	const root = gitRoot(folder);
	if (!root) return undefined;
	const [status, commit, branches, { main, trees }] = await Promise.all([
		gitStatus(root),
		git(root, ['log', '-1', '--format=%h%x00%ct%x00%s']).catch(() => ''),
		gitBranches(root),
		gitTrees(root),
	]);
	const [id, at, title] = commit.trim().split('\0');
	const remote = id && status.branch && canGoOnline() ? await gitRemote(root, status.branch) : undefined;
	return {
		name: path.basename(main),
		...status,
		...(await gitCommits(root, id ? status : {})),
		...(remote ? { remote: remote.name } : {}),
		...(id ? { commit: { id, title, at: Number(at) * 1000 } } : {}),
		branches,
		worktrees: trees.map((tree) => ({ ...tree, current: realPath(tree.folder) === realPath(root) })),
	};
}
