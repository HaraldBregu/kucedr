import { git } from './git.mjs';

// The commits after one ref up to another, newest first, merges left out. Without a starting ref
// they start after the latest tag, or at the first commit of a repository that has no tag.
export function commits(folder, from, to = 'HEAD') {
	let since = from;
	if (!since) {
		try {
			since = git(folder, 'describe', '--tags', '--abbrev=0', to);
		} catch {
			since = '';
		}
	}
	const log = git(
		folder,
		'log',
		'--no-merges',
		'--date=short',
		'--pretty=format:%h%x1f%ad%x1f%an%x1f%s',
		since ? `${since}..${to}` : to
	);
	const items = log
		? log.split('\n').map((line) => {
				const [hash, date, author, subject] = line.split('\x1f');
				return { hash, date, author, subject };
			})
		: [];
	return { since, items };
}
