import { acting, type BrowserTab } from './pane';

export function driven(tab: BrowserTab): boolean {
	return tab.chat !== undefined && acting.has(tab.chat);
}
