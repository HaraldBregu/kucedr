import type { WebContents } from 'electron';
import { setLastWorkspace } from '../settings_store';
import { boundWorkspaces } from './bound';
import { openWorkspace } from './open';
import { resolveWorkspace } from './resolve';
import { transientContents } from './transient';

export function bindWorkspace(contents: WebContents, id: string): void {
	const workspace = resolveWorkspace(id);
	const key = contents.id;
	if (!boundWorkspaces.has(key)) contents.once('destroyed', () => boundWorkspaces.delete(key));
	boundWorkspaces.set(key, id);
	openWorkspace(workspace);
	if (!transientContents.has(key)) setLastWorkspace(id);
}
