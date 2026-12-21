import path from 'node:path';
import { realPath } from '../../shared/real_path';
import { isPathWithin } from '../permissions/permissions_path';
import { personalFolders } from './personal';

const GLOB = /[*?[\]]/;

// trusted: places the user opened, followed through links as the permission checks do. own: the sandbox's own
// places, which a command can replace with a link, so they are passed as they are and the runtime follows a link only within them.
export function readPolicy(
	denies: readonly string[],
	trusted: readonly string[],
	own: readonly string[]
): { denyRead: string[]; allowRead: string[] } {
	const deny = denies.map((root) => (GLOB.test(root) ? root : realPath(root)));
	const fold = (value: string): string => (process.platform === 'darwin' ? value.toLowerCase() : value);
	const denied = deny.filter((root) => !GLOB.test(root)).map(fold);
	const open = (root: string): boolean => !denied.some((blocked) => isPathWithin(blocked, fold(root)));
	const user = trusted.map(realPath);
	if (user.some((root) => path.dirname(root) === root)) return { denyRead: deny, allowRead: [] };
	return {
		denyRead: [...personalFolders(), ...deny],
		allowRead: [...new Set([...user.filter(open), ...own.filter((root) => open(root) && open(realPath(root)))])],
	};
}
