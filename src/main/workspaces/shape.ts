import type { WorkspaceShape } from '../../shared/workspaces_types';
import { workspaceEntry } from './entry';

export function setWorkspaceShape(id: string, shape: WorkspaceShape): void {
	const { record, save } = workspaceEntry(id);
	if (shape === 'circle') delete record.shape;
	else record.shape = shape;
	save();
}
