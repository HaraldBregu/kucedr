import { realPath } from '../../shared/real_path';
import { isPathWithin } from './permissions_path';
import { protectedRoots } from './protected';
import { samePathOrWithin } from './same_path_or_within';
import { sharedSkills } from './shared';
import type { PermissionKind } from './permissions_types';
import { within, type SeenRoots } from './within';

export function isProtectedTarget(target: string, kind: PermissionKind, roots = protectedRoots(), seen?: SeenRoots): boolean {
	const inside = within(target, seen);
	if (kind === 'read')
		return roots.read.some(
			(root) =>
				inside(root) &&
				!(roots.foreign.includes(root) ? sharedSkills() : roots.open).some(
					(directory) => samePathOrWithin(directory, root) && isPathWithin(directory, realPath(target))
				)
		);
	return roots.write.some(
		(root) =>
			inside(root) &&
			!roots.writable.some(
				(directory) => samePathOrWithin(directory, root) && isPathWithin(directory, realPath(target))
			)
	);
}
