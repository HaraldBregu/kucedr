import { pendingWorktrees } from '../agent/session/session_pending_worktrees';
import { keptTrees } from './kept';

const KEPT_MAX = 50;

// Writes down the worktrees of the chats not sent yet; a sent chat keeps its own in its info.json.
export function keepTrees(): void {
	try {
		keptTrees().set('trees', Object.fromEntries([...pendingWorktrees].slice(-KEPT_MAX)));
	} catch (error) {
		console.warn('[Git]', 'The worktrees of chats not sent yet could not be saved.', error);
	}
}
