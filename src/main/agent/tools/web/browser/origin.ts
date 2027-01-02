import type { BrowserTab, FrameWorld } from './pane';
import { top } from './top';

export function origin(tab: BrowserTab, frame?: FrameWorld): string {
	const url = frame?.url ?? top(tab.view.webContents);
	return URL.canParse(url) ? new URL(url).origin : '';
}
