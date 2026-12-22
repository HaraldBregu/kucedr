import { WebContentsView, type BrowserWindow } from 'electron';

const SHOWN_MS = 4_000;
const WIDTH = 420;
const HEIGHT = 56;
const TOP = 24;

export function notice(host: BrowserWindow, site: string, text: string): () => void {
	const view = new WebContentsView({ webPreferences: { sandbox: true, javascript: false, focusOnNavigation: false } });
	const contents = view.webContents;
	const page = `<body style="margin:0;padding:9px 20px;background:#202124;color:#fff;font:13px/19px system-ui;text-align:center;white-space:nowrap"><div style="overflow:hidden;text-overflow:ellipsis;direction:rtl"><bdi dir="ltr">${site}</bdi></div><div style="overflow:hidden;text-overflow:ellipsis">${text}</div>`;
	const place = (): void =>
		view.setBounds({ x: Math.round((host.getContentBounds().width - WIDTH) / 2), y: TOP, width: WIDTH, height: HEIGHT });
	place();
	host.on('resize', place);
	view.setBorderRadius(16);
	host.contentView.addChildView(view);
	void contents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`).catch(() => undefined);
	const clear = (): void => {
		clearTimeout(timer);
		if (contents.isDestroyed()) return;
		if (!host.isDestroyed()) {
			host.off('resize', place);
			host.contentView.removeChildView(view);
		}
		contents.close();
	};
	const timer = setTimeout(clear, SHOWN_MS);
	return clear;
}
