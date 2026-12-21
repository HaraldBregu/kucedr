import { WebContentsView, type BrowserWindow } from 'electron';

const SHOWN_MS = 4_000;
const WIDTH = 420;
const HEIGHT = 40;
const TOP = 24;

export function notice(host: BrowserWindow, text: string): () => void {
	const view = new WebContentsView({ webPreferences: { sandbox: true, javascript: false, focusOnNavigation: false } });
	const contents = view.webContents;
	const page = `<body style="margin:0;background:#202124"><div style="padding:0 20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center;color:#fff;font:13px/${HEIGHT}px system-ui">${text}`;
	const place = (): void =>
		view.setBounds({ x: Math.round((host.getContentBounds().width - WIDTH) / 2), y: TOP, width: WIDTH, height: HEIGHT });
	place();
	host.on('resize', place);
	view.setBorderRadius(HEIGHT / 2);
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
