import type { GitRepository } from '../../shared/git';
import { git } from './run';

const COMMITS_MAX = 50;

// The commits of the branch still to push and to pull. A branch that was never pushed has those that no remote has.
export async function gitCommits(root: string, { branch, ahead, behind }: { branch?: string; ahead?: number; behind?: number }): Promise<Pick<GitRepository, 'ahead' | 'behind' | 'unpushed' | 'unpulled'>> {
	const list = async (...range: string[]): Promise<GitRepository['unpushed']> =>
		(await git(root, ['log', `--max-count=${COMMITS_MAX}`, '-z', '--format=%h %s', ...range, '--']))
			.split('\0')
			.filter(Boolean)
			.map((line) => ({ id: line.slice(0, line.indexOf(' ')), title: line.slice(line.indexOf(' ') + 1) }));
	if (ahead !== undefined) {
		const [unpushed, unpulled] = await Promise.all([ahead ? list('@{upstream}..HEAD') : [], behind ? list('HEAD..@{upstream}') : []]);
		return { ahead, behind: behind ?? 0, unpushed, unpulled };
	}
	const none = { ahead: 0, behind: 0, unpushed: [], unpulled: [] };
	if (!branch || !(await git(root, ['for-each-ref', '--count=1', 'refs/remotes']))) return none;
	const own = ['HEAD', '--not', '--remotes'];
	const [count, unpushed] = await Promise.all([git(root, ['rev-list', '--count', ...own, '--']), list(...own)]);
	return { ...none, ahead: Number(count), unpushed };
}
