import { driven } from './driven';
import { GESTURE_MS } from './limits';
import type { BrowserTab } from './pane';

export function gesture(tab: BrowserTab): boolean {
	return !driven(tab) && Date.now() - (tab.touched ?? 0) <= GESTURE_MS;
}
