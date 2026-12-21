import type { BrowserTab } from './pane';

export function inspect(tab: BrowserTab, at?: { readonly x: number; readonly y: number }): void {
	const contents = tab.view.webContents;
	const pick = (): void => {
		if (at) contents.inspectElement(at.x, at.y);
	};
	if (!contents.isDevToolsOpened()) {
		contents.once('devtools-opened', pick);
		contents.openDevTools({ mode: 'detach' });
	} else if (at) pick();
	else contents.closeDevTools();
}
