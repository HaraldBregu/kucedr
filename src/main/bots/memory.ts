import path from 'node:path';
import type { Workspace } from '../workspaces/types';

// A bot's own memory: the workspace with its memory folder moved under bots/<id>; knowledge stays shared.
// The id keeps the default workspace's legacy migrations away from it.
export function botMemory(workspace: Workspace, botId: string): Workspace {
	return { ...workspace, id: `${workspace.id}:bot:${botId}`, memory: path.join(workspace.memory, 'bots', botId) };
}
