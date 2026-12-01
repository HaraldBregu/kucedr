import type { WebContents } from 'electron';
import { WorkspacesChannels } from '../../shared/ipc_channels_definitions';
import { paneShown } from '../agent/tools/web/browser/pane';
import { bindWorkspace } from './bind';

export function switchWorkspace(contents: WebContents, id: string): void {
	bindWorkspace(contents, id);
	paneShown.get(contents)?.view.setVisible(false);
	paneShown.delete(contents);
	contents.send(WorkspacesChannels.changed);
}
