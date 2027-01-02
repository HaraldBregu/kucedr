import { currentWorkspace } from '../../../../workspaces/current';
import { closedTabs } from './closed';
import { paneEvents } from './pane';

export function forget(url?: string): void {
	const { id } = currentWorkspace();
	const kept = closedTabs.filter(
		(closed) =>
			closed.workspace !== id || (url !== undefined && !closed.pages.entries.some((entry) => entry.url === url))
	);
	closedTabs.splice(0, Infinity, ...kept);
	paneEvents.emit('change');
}
