import { existsSync } from 'node:fs';
import { sessionWorktree } from '../agent/session/session_worktree';
import { phrase } from '../phrase';
import { currentWorkspace } from '../workspaces/current';
import type { Workspace } from '../workspaces/types';
import { checkTree } from './check';

// The workspace as a chat with a worktree of its own sees it: that is its files.
export function treeWorkspace(sessionId: string): Workspace | undefined {
	const workspace = currentWorkspace();
	const tree = sessionWorktree(workspace.sessions, sessionId);
	if (!tree) return undefined;
	if (!existsSync(tree.folder)) throw new Error(phrase('worktreeMissing', { folder: tree.folder }));
	checkTree(tree.folder, tree.git);
	return { ...workspace, files: tree.folder, git: tree.git };
}
