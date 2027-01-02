import type { BrowserTab } from './pane';
import { strip } from './strip';

export function place(tab: BrowserTab, index: number): void {
	const order = strip().filter((item) => item !== tab);
	order.splice(index, 0, tab);
	order.forEach((item, at) => (item.position = at));
}
