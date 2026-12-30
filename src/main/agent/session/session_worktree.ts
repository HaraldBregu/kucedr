import { readSealed } from '../../vault/read';
import { infoFile } from './session_info_file';
import { pendingWorktrees } from './session_pending_worktrees';

export interface SessionWorktree {
	readonly folder: string;
	// The git folder its repository's worktrees share.
	readonly git: string;
}

// The worktree a chat works in, from its start marker or its info.json.
export function sessionWorktree(sessionsPath: string, sessionId: string): SessionWorktree | undefined {
	const pending = pendingWorktrees.get(sessionId);
	if (pending) return pending;
	try {
		const { worktree } = JSON.parse(readSealed(infoFile(sessionsPath, sessionId))) as { worktree?: Partial<SessionWorktree> };
		return typeof worktree?.folder === 'string' && typeof worktree.git === 'string' ? { folder: worktree.folder, git: worktree.git } : undefined;
	} catch {
		return undefined;
	}
}
