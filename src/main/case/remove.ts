import { existsSync, rmSync } from 'node:fs';
import type { LeftIndex } from '../../shared/workspaces_types';
import { discardRagMirror } from '../agent/knowledge/rag/discard';
import { ragVectorFile } from '../agent/knowledge/rag/vector_file';
import { samePathOrWithin } from '../agent/permissions/same_path_or_within';
import { memories } from '../memory/all';
import { dropMemory } from '../memory/drop';
import { workspaceScope } from '../workspaces/scope';
import type { Workspace } from '../workspaces/types';

export async function removeCase(workspace: Workspace): Promise<LeftIndex | null> {
	const folder = workspace.case;
	if (!folder || !existsSync(folder)) return null;
	const left = await workspaceScope.run(workspace, discardRagMirror);
	const { endRagScan } = await import('../agent/knowledge/rag/scan');
	await endRagScan(workspaceScope.run(workspace, ragVectorFile));
	for (const memory of [...memories.keys()])
		if (samePathOrWithin(memory, folder)) await dropMemory(memory);
	rmSync(folder, { recursive: true, force: true });
	return left;
}
