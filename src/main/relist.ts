import { BrowserWindow } from 'electron';
import { AgentChannels } from '../shared/ipc_channels_definitions';

let waiting: NodeJS.Timeout | undefined;

// Chats were deleted or archived: every window reads its chat lists again, once for all that go together.
export function relist(): void {
	waiting ??= setTimeout(() => {
		waiting = undefined;
		for (const window of BrowserWindow.getAllWindows())
			if (!window.isDestroyed()) window.webContents.send(AgentChannels.sessionsChanged);
	}, 100);
}
