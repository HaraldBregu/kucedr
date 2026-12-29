import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { listBots } from '../bots/list';
import { listWorkspaces } from '../workspaces/list';
import { channelRecord } from './record';

/** The bot an added channel talks to; none for a chat app's first channel, which talks to the main agent, once that bot is deleted, or
 * while its workspace's folder is not found. */
export function channelBot(id: string): Bot | undefined {
	const { bot } = channelRecord(id);
	const found = bot ? listBots().find((item) => item.id === bot) : undefined;
	const workspace = found && listWorkspaces().find((entry) => entry.id === (found.workspace ?? DEFAULT_WORKSPACE));
	return workspace && !workspace.missing ? found : undefined;
}
