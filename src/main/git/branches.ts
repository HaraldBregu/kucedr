import type { GitBranchInfo } from '../../shared/git';
import { git } from './run';

// The branches here, last used first, then those only a remote has.
export async function gitBranches(root: string): Promise<GitBranchInfo[]> {
	const refs = (await git(root, ['for-each-ref', '--sort=-committerdate', '--format=%(refname)', 'refs/heads', 'refs/remotes'])).split('\n').filter(Boolean);
	const branches = new Map<string, GitBranchInfo>();
	for (const ref of refs) if (ref.startsWith('refs/heads/')) branches.set(ref.slice(11), { name: ref.slice(11) });
	for (const ref of refs) {
		const [, remote, name] = /^refs\/remotes\/([^/]+)\/(.+)$/.exec(ref) ?? [];
		if (name && name !== 'HEAD' && !branches.has(name)) branches.set(name, { name, remote });
	}
	return [...branches.values()];
}
