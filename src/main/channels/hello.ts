import { DEFAULT_WORKSPACE, DEFAULT_WORKSPACE_NAME } from '../../shared/workspaces_types';
import { listWorkspaces } from '../workspaces/list';
import { channelRecord } from './record';

export function hello(id: string): string {
	const { workspace = DEFAULT_WORKSPACE } = channelRecord(id);
	const workspaces = listWorkspaces();
	const here = workspaces.find((entry) => entry.id === workspace)?.name ?? DEFAULT_WORKSPACE_NAME;
	const others = workspaces.filter((entry) => entry.name !== here && !entry.missing).map((entry) => entry.name);
	return `Send a message to talk to your Kucedr agent. It works in the workspace "${here}" now.${others.length ? ` Ask it to switch to another one: ${others.join(', ')}.` : ''} Send /new to start a new chat in ${DEFAULT_WORKSPACE_NAME}.`;
}
