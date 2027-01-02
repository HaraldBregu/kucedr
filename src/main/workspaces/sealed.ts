import { buildWorkspace } from './build';
import { resolveWorkspace } from './resolve';
import type { Workspace } from './types';

export function sealedWorkspace(id: string): Workspace {
	const { root, files } = resolveWorkspace(id);
	return buildWorkspace(id, root, files, true);
}
