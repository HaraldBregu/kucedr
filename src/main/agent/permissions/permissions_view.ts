import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { currentWorkspace } from '../../workspaces/current';
import { excludedFolders } from '../../workspaces/excluded';
import { getAgentProfileDocument } from '../agent_profiles';
import { protectedRoots } from './protected';
import type { PermissionRules, PermissionsSchema, PermissionsView } from './permissions_types';

export function permissionsView(permissions: PermissionsSchema): PermissionsView {
	const roots = protectedRoots();
	const { droppedRules } =
		currentWorkspace().id === DEFAULT_WORKSPACE ? getAgentProfileDocument('chat') : {};
	const excluded = excludedFolders(currentWorkspace().id);
	const kept = ({ allow, deny }: PermissionRules): PermissionRules => ({
		allow,
		deny: deny.filter((rule) => !(rule.recursive && excluded.includes(rule.root))),
	});
	return {
		read: kept(permissions.read),
		write: kept(permissions.write),
		exec: kept(permissions.exec),
		protected: { read: [...roots.read, ...excluded], write: roots.write.filter((root) => !roots.read.includes(root)) },
		dropped: Array.isArray(droppedRules)
			? droppedRules.filter((rule): rule is string => typeof rule === 'string')
			: [],
	};
}
