import type { WorkspaceTreeEntry } from '@shared/agent_types';
import type { WorkspaceIndex } from './links';

// Every file and folder of the workspace, by path, to tell which paths a chat names are there.
export async function workspaceIndex(): Promise<WorkspaceIndex> {
	const [root, entries] = await Promise.all([window.agent.getWorkspaceLocation(), window.agent.listWorkspaceFiles()]);
	const kinds = new Map<string, 'file' | 'directory'>();
	const walk = (items: readonly WorkspaceTreeEntry[]): void =>
		items.forEach((entry) => {
			kinds.set(entry.path.replace(/\\/g, '/'), entry.type);
			walk(entry.children ?? []);
		});
	walk(entries);
	return { root, kinds };
}
