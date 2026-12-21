import type { WebContents } from 'electron';
import { WorkspacesChannels } from '../../shared/ipc_channels_definitions';
import { leaveFullScreen } from '../agent/tools/web/browser/leave';
import { paneShown } from '../agent/tools/web/browser/pane';
import { bindWorkspace } from './bind';

export function switchWorkspace(contents: WebContents, id: string): void {
	bindWorkspace(contents, id);
	const tab = paneShown.get(contents);
	if (tab && tab.workspace.id !== id) {
		if (tab.full) void leaveFullScreen(tab);
		tab.view.setVisible(false);
		paneShown.delete(contents);
	}
	contents.send(WorkspacesChannels.changed);
}
