import { pendingWorktrees } from '../agent/session/session_pending_worktrees';
import { keptTrees } from './kept';

// Gives chats that were not sent before the app was closed their worktree back, so that they do not go on in the workspace's folder.
export function restoreTrees(): void {
	for (const [sessionId, tree] of Object.entries(keptTrees().get('trees')))
		if (typeof tree?.folder === 'string' && typeof tree.git === 'string') pendingWorktrees.set(sessionId, tree);
}
