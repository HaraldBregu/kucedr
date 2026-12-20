import type { WorkspaceRecord } from '../../shared/workspaces_types';
import { DEFAULT_WORKSPACE_NAME, WORKSPACE_NAME_MAX } from '../../shared/workspaces_types';

export function workspaceName(name: string, others: readonly WorkspaceRecord[]): string {
	const trimmed = name.trim();
	if (!trimmed || trimmed.length > WORKSPACE_NAME_MAX) throw new Error(`A workspace name has 1 to ${WORKSPACE_NAME_MAX} characters.`);
	const taken = [DEFAULT_WORKSPACE_NAME, ...others.map((record) => record.name)].map((entry) =>
		entry.toLowerCase()
	);
	if (taken.includes(trimmed.toLowerCase()))
		throw new Error(`A workspace named "${trimmed}" already exists.`);
	return trimmed;
}
