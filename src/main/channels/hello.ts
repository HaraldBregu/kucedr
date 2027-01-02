import { DEFAULT_WORKSPACE, type WorkspaceInfo } from '../../shared/workspaces_types';
import { listWorkspaces } from '../workspaces/list';
import { channelBot } from './bot';
import { channelRecord } from './record';
import { phrase } from '../phrase';

/** group: others read it too, so it names no workspace but the one the chat works in. */
export function hello(id: string, group = false): string {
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
	const others = group ? '' : workspaces.filter((entry) => shown(entry) !== here && !entry.missing).map(shown).join(', ');
	return phrase(others ? 'channelHelloOthers' : 'channelHello', { here, others, name });
}
