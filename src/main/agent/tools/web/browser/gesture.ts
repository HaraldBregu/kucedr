import { GESTURE_MS } from './limits';
import { acting, type BrowserTab } from './pane';

export function gesture(tab: BrowserTab): boolean {
	return !(tab.chat && acting.has(tab.chat)) && Date.now() - (tab.touched ?? 0) <= GESTURE_MS;
}
