import path from 'node:path';
import { realPath } from '../../shared/real_path';
import { isPathWithin } from '../permissions/permissions_path';
import { around } from './around';
import { personalFolders } from './personal';

const GLOB = /[*?[\]]/;

export function readPolicy(
	denies: readonly string[],
	opened: readonly string[],
	replaceable: readonly string[],
	writable: readonly string[] = [],
	shared: readonly string[] = [],
	checked: readonly string[] = []
): { denyRead: string[]; allowRead: string[] } {
	const deny = denies.map((root) => (GLOB.test(root) ? root : realPath(root)));
	const fold = (value: string): string => (process.platform === 'darwin' ? value.toLowerCase() : value);
	const denied = deny.filter((root) => !GLOB.test(root)).map(fold);
	const kept = shared.map(fold);
	const open = (root: string): boolean =>
		!denied.some(
			(blocked) =>
				isPathWithin(blocked, fold(root)) &&
				!kept.some((folder) => isPathWithin(blocked, folder) && isPathWithin(folder, fold(root)))
		);
	const carved = (root: string): string =>
		process.platform === 'darwin' && !GLOB.test(root) && kept.some((folder) => isPathWithin(fold(root), folder))
			? root.replace(/[A-Za-z0-9](?!.*[A-Za-z0-9])/, '[$&]')
			: root;
	const user = [...opened.map(realPath), ...checked];
	if (user.some((root) => path.dirname(root) === root)) return { denyRead: deny.map(carved), allowRead: [...shared] };
	const allowRead = [...user.filter(open), ...replaceable.filter((root) => open(root) && open(realPath(root)))];
	const writes = writable.map(realPath);
	return {
		denyRead: [...personalFolders(), ...deny.map(carved)],
		allowRead: [
			...new Set(process.platform === 'linux' ? allowRead.flatMap((root) => around(root, writes)).filter(open) : allowRead),
		],
	};
}
