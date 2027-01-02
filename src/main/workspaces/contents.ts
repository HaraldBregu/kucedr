import { webContents, type WebContents } from 'electron';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { boundWorkspaces } from './bound';

export function workspaceContents(id: string): WebContents[] {
	return webContents
		.getAllWebContents()
		.filter(
			(contents) =>
				!contents.isDestroyed() && (boundWorkspaces.get(contents.id) ?? DEFAULT_WORKSPACE) === id
		);
}
