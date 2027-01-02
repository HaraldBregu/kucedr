import { workspaceTabs } from './local';
import type { BrowserTab } from './pane';

export function strip(): BrowserTab[] {
	return workspaceTabs().sort(
		(a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || a.position - b.position
	);
}
