import { git } from './run';

// The remote a branch is pushed to: the one it follows, else origin, else the first. follows: it follows its own name there.
export async function gitRemote(root: string, branch: string): Promise<{ name: string; follows: boolean } | undefined> {
	const [remotes, upstream] = await Promise.all([
		git(root, ['remote']),
		git(root, ['for-each-ref', '--format=%(upstream:remotename)%00%(upstream:remoteref)', `refs/heads/${branch}`]),
	]);
	const names = remotes.split('\n').filter(Boolean);
	const [followed, ref] = upstream.trim().split('\0');
	const name = [followed, 'origin', names[0]].find((item) => item && names.includes(item));
	return name ? { name, follows: name === followed && ref === `refs/heads/${branch}` } : undefined;
}
