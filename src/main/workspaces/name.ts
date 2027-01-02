import type { WorkspaceRecord } from '../../shared/workspaces_types';
import { DEFAULT_WORKSPACE_NAME, WORKSPACE_NAME_MAX } from '../../shared/workspaces_types';
import { phrase } from '../phrase';

export function workspaceName(name: string, others: readonly WorkspaceRecord[]): string {
	const trimmed = name.trim();
	if (!trimmed || trimmed.length > WORKSPACE_NAME_MAX) throw new Error(phrase('workspaceNameLength', { WORKSPACE_NAME_MAX }));
	const taken = [DEFAULT_WORKSPACE_NAME, ...others.map((record) => record.name)].map((entry) =>
		entry.toLowerCase()
	);
	if (taken.includes(trimmed.toLowerCase()))
		throw new Error(phrase('workspaceNameTaken', { trimmed }));
	return trimmed;
}
