import path from 'node:path';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import type { Workspace } from './types';

// A sealed case keeps its memory, knowledge and Library under ~/.kucedr/sealed/<id>; every other
// workspace shares them at the top of ~/.kucedr.
export function buildWorkspace(id: string, root: string, files: string, sealed = false): Workspace {
	const own = sealed ? path.join(root, 'sealed', id) : root;
	return Object.freeze({
		id,
		root,
		files,
		sessions: path.join(root, 'sessions'),
		library: path.join(own, 'library'),
		memory: path.join(own, 'memory'),
		rag: path.join(own, 'rag'),
		browser: id === DEFAULT_WORKSPACE ? path.join(root, 'browser') : path.join(root, 'browser', id),
		coder: path.join(root, 'coder'),
		settings: path.join(root, 'settings'),
		partition: id === DEFAULT_WORKSPACE ? 'persist:agent-browser' : `persist:agent-browser-${id}`,
		...(sealed ? { case: own } : {}),
	});
}
