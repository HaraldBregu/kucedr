import type { BrowserTab } from './pane';

export function fillWindow(tab: BrowserTab): void {
	const { host, view } = tab;
	if (!host || host.isDestroyed() || tab.full) return;
	const contents = view.webContents;
	const fill = (): void => {
		const { width, height } = host.getContentBounds();
		view.setBounds({ x: 0, y: 0, width, height });
	};
	const leave = (): void => {
		contents.off('leave-html-full-screen', leave);
		contents.off('destroyed', leave);
		if (host.isDestroyed()) return;
		host.off('resize', fill);
		if (contents.isDestroyed()) host.setFullScreen(false);
		else if (tab.full) view.setBounds(tab.full);
		tab.full = undefined;
	};
	tab.full = view.getBounds();
	host.on('resize', fill);
	contents.once('leave-html-full-screen', leave);
	contents.once('destroyed', leave);
	fill();
}
