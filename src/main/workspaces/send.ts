import { workspaceContents } from './contents';

export function sendToWorkspace(id: string, channel: string, ...args: unknown[]): void {
	for (const contents of workspaceContents(id)) contents.send(channel, ...args);
}
