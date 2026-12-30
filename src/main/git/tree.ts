import { existsSync } from 'node:fs';
import path from 'node:path';
import { phrase } from '../phrase';
import { realPath } from '../shared/real_path';
import { gitBranches } from './branches';
import { checkTree } from './check';
import { gitRoot } from './root';
import { git } from './run';
import { gitTrees } from './trees';

// The worktree a branch is checked out in, made next to the repository's main checkout when there is none; a name no branch has
// becomes a new branch from the folder's commit. folder: the same place in it as the given one. git: the folder all worktrees share.
export async function branchTree(from: string, branch: string): Promise<{ readonly folder: string; readonly git: string }> {
	const root = gitRoot(from);
	if (!root) throw new Error(phrase('worktreeNoRepository'));
	await git(root, ['check-ref-format', `refs/heads/${branch}`]).catch(() => {
		throw new Error(phrase('worktreeName', { branch }));
	});
	if (branch.startsWith('-') || branch === 'HEAD') throw new Error(phrase('worktreeName', { branch }));
	const shared = realPath(path.resolve(root, (await git(root, ['rev-parse', '--git-common-dir'])).trim()));
	const { main, trees } = await gitTrees(root);
	const within = path.relative(realPath(root), realPath(from));
	const known = trees.find((tree) => tree.branch === branch)?.folder;
	if (known) {
		const folder = path.join(realPath(known), within);
		checkTree(folder, shared);
		if (!existsSync(folder)) throw new Error(phrase('worktreeMissing', { folder }));
		return { folder, git: shared };
	}
	if (!(await git(root, ['rev-parse', '--verify', '--quiet', 'HEAD']).catch(() => ''))) throw new Error(phrase('worktreeNoCommit'));
	const name = branch.replace(/[\\/:*?"<>|\s]+/g, '-');
	const parent = `${realPath(main)}-worktrees`;
	let tree = path.join(parent, name);
	for (let count = 2; existsSync(tree); count += 1) tree = path.join(parent, `${name}-${count}`);
	const folder = path.join(tree, within);
	checkTree(folder, shared);
	const found = (await gitBranches(root)).find((item) => item.name === branch);
	await git(
		root,
		['worktree', 'add', ...(!found ? ['--no-track', '-b', branch, tree] : found.remote ? ['--track', '-b', branch, tree, `refs/remotes/${found.remote}/${branch}`] : [tree, branch])],
		300_000
	);
	if (!existsSync(folder)) throw new Error(phrase('worktreeMissing', { folder }));
	return { folder, git: shared };
}
