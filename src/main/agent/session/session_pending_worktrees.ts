import type { SessionWorktree } from './session_worktree';

// Chats started in a worktree before their first message creates them on disk.
export const pendingWorktrees = new Map<string, SessionWorktree>();
