import { driven } from './driven';
import { gesture } from './gesture';
import { GESTURE_MS } from './limits';
import { acted, type BrowserTab } from './pane';

export function free(tab: BrowserTab): boolean {
	return gesture(tab) || (!driven(tab) && Date.now() - (acted.get(tab.chat ?? '') ?? 0) > GESTURE_MS);
}
