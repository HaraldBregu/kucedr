import { DEFAULT_WORKSPACE, type WorkspaceInfo } from '../../shared/workspaces_types';
import { listWorkspaces } from '../workspaces/list';
import { channelBot } from './bot';
import { channelRecord } from './record';
import { phrase } from '../phrase';

export function hello(id: string): string {
	const { plugin, workspace = DEFAULT_WORKSPACE } = channelRecord(id);
	if (plugin) {
		const bot = channelBot(id);
		return bot ? phrase('channelHelloBot', { bot: bot.name }) : phrase('channelHelloNoBot');
	}
	const workspaces = listWorkspaces();
	const name = phrase('personalName');
	const shown = (entry: WorkspaceInfo): string => (entry.id === DEFAULT_WORKSPACE ? name : entry.name);
	const current = workspaces.find((entry) => entry.id === workspace);
	const here = current ? shown(current) : name;
	const others = workspaces.filter((entry) => shown(entry) !== here && !entry.missing).map(shown).join(', ');
	return phrase(others ? 'channelHelloOthers' : 'channelHello', { here, others, name });
}
