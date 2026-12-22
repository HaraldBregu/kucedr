import { leaveFullScreen } from './leave';
import { notice } from './notice';
import { origin } from './origin';
import type { BrowserTab } from './pane';
import { words } from './words';

export function fillWindow(tab: BrowserTab): void {
	const { host, view } = tab;
	if (!host || host.isDestroyed() || tab.full) return;
	const contents = view.webContents;
	const clear = notice(host, words().fullScreen.replace('{{site}}', () => origin(tab)));
	const fill = (): void => {
		const { width, height } = host.getContentBounds();
		view.setBounds({ x: 0, y: 0, width, height });
	};
	const exit = (): void => void leaveFullScreen(tab);
	const leave = (): void => {
		contents.off('leave-html-full-screen', leave);
		contents.off('destroyed', leave);
		clear();
		const bounds = tab.full;
		tab.full = undefined;
		if (host.isDestroyed()) return;
		host.off('resize', fill);
		host.off('leave-full-screen', exit);
		host.off('closed', exit);
		if (contents.isDestroyed()) host.setFullScreen(false);
		else if (bounds) view.setBounds(bounds);
	};
	tab.full = view.getBounds();
	host.on('resize', fill);
	host.once('leave-full-screen', exit);
	host.once('closed', exit);
	contents.once('leave-html-full-screen', leave);
	contents.once('destroyed', leave);
	fill();
}
