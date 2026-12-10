import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { listBots } from './list';

// The bots of one workspace, for the sidebar; runs look bots up across every workspace.
export function workspaceBots(workspace: string): Bot[] {
	return listBots().filter((bot) => (bot.workspace ?? DEFAULT_WORKSPACE) === workspace);
}
