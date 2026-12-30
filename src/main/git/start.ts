import { randomUUID } from 'node:crypto';
import { pendingBots } from '../agent/session/session_pending_bots';
import { pendingWorktrees } from '../agent/session/session_pending_worktrees';
import { sessionBot } from '../bots/session';
import { sessionFolder } from '../folder';
import { phrase } from '../phrase';
import { currentWorkspace } from '../workspaces/current';
import { keptTrees } from './kept';
import { branchTree } from './tree';

const KEPT_MAX = 50;

// Starts a chat in a branch's worktree, with the bot of the chat it was asked from.
export async function startTree(from: string, branch: string): Promise<{ sessionId: string; botId?: string }> {
	const folder = sessionFolder(from);
	if (!folder) throw new Error(phrase('worktreeNoRepository'));
	const bot = sessionBot(currentWorkspace().sessions, from);
	const tree = await branchTree(folder, branch.trim());
	const sessionId = randomUUID();
	pendingWorktrees.set(sessionId, tree);
	keptTrees().set('trees', Object.fromEntries([...pendingWorktrees].slice(-KEPT_MAX)));
	if (bot) pendingBots.set(sessionId, bot.id);
	return { sessionId, ...(bot ? { botId: bot.id } : {}) };
}
