import { paneTabs, type BrowserTab } from './pane';

export function kin(tab: BrowserTab): BrowserTab[] {
	return [...paneTabs.values()].filter(
		(item) => item !== tab && tab.family !== undefined && item.family === tab.family
	);
}
