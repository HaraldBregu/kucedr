import type { PermissionKind, PermissionRule, PermissionRules, PermissionsSchema } from './permissions_types';

export function withDefaultPermissions(
	permissions: PermissionsSchema,
	workspace: PermissionRule,
	excluded: readonly string[] = []
): PermissionsSchema {
	const rules = (kind: PermissionKind): PermissionRules => ({
		allow: [{ ...workspace }, ...permissions[kind].allow],
		deny: [...excluded.map((root) => ({ root, recursive: true })), ...permissions[kind].deny],
	});
	return { read: rules('read'), write: rules('write'), exec: rules('exec') };
}
