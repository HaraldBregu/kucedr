import { session } from 'electron';
import { paneDownloads, paneTabs } from './pane';
import { unfinished } from './unfinished';

// Clears the in-memory profile of tabs that are not direct, once its last tab is closed and no download from it is
// unfinished, as clearing it ends those.
export function wipe(partition: string): void {
	if ([...paneTabs.values()].some((tab) => tab.partition === partition)) return;
	if (paneDownloads.some((download) => download.partition === partition && unfinished(download))) return;
	void session.fromPartition(partition).clearData().catch(() => undefined);
}
