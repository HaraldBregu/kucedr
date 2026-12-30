import { EventEmitter } from 'node:events';
import type { WebContents } from 'electron';

interface Entry {
	url: string;
	title: string;
}

export class Contents extends EventEmitter {
	static next = 1;
	readonly id = Contents.next++;
	entries: Entry[] = [];
	index = -1;
	destroyed = false;
	crashed = false;
	loading = false;
	focused = false;
	muted = false;
	audible = false;
	zoom = 1;
	devtools = false;
	titles: Record<string, string> = {};
	page: (url: string) => { code?: number; fail?: [number, string]; hang?: boolean } = () => ({});
	script: (code: string) => unknown = () => undefined;
	opened?: (details: object) => { action: string; createWindow?: (options: object) => unknown; outlivesOpener?: boolean };
	opener?: object;
	readonly commands: [string, object | undefined][] = [];
	readonly answers: Record<string, (params: object) => unknown> = {};

	constructor(readonly session: Session) {
		super();
	}

	readonly debugger = Object.assign(new EventEmitter(), {
		attach: jest.fn(),
		sendCommand: jest.fn(async (method: string, params?: object) => {
			this.commands.push([method, params]);
			return this.answers[method]?.(params ?? {}) ?? {};
		}),
	});
	readonly navigationHistory = {
		canGoBack: () => this.index > 0,
		canGoForward: () => this.index < this.entries.length - 1,
		goBack: () => this.show(this.index - 1),
		goForward: () => this.show(this.index + 1),
		goToIndex: (index: number) => this.show(index),
		getAllEntries: () => this.entries,
		getActiveIndex: () => this.index,
		clear: () => undefined,
		restore: jest.fn(async ({ entries, index }: { entries: Entry[]; index: number }) => {
			this.entries = [...entries];
			this.show(index);
		}),
	};
	readonly mainFrame = Object.assign({ executeJavaScript: jest.fn(async () => 'text/html') }, { url: '' });
	readonly loadURL = jest.fn(async (url: string, _options?: object) => this.navigate(url));
	readonly reload = jest.fn(() => this.show(this.index));
	readonly reloadIgnoringCache = jest.fn();
	readonly stop = jest.fn();
	readonly print = jest.fn();
	readonly downloadURL = jest.fn();
	readonly findInPage = jest.fn();
	readonly stopFindInPage = jest.fn();
	readonly savePage = jest.fn(async () => undefined);
	readonly insertCSS = jest.fn(async () => '');
	readonly sendInputEvent = jest.fn();
	readonly setWebRTCIPHandlingPolicy = jest.fn();
	readonly printToPDF = jest.fn(async () => Buffer.from('%PDF'));
	readonly executeJavaScript = jest.fn(async (code: string, _gesture?: boolean) => this.script(code));
	readonly executeJavaScriptInIsolatedWorld = jest.fn(async () => 0);
	readonly focus = jest.fn(() => {
		this.focused = true;
	});
	readonly send = jest.fn();
	readonly close = jest.fn(() => {
		if (this.destroyed) return;
		this.destroyed = true;
		this.emit('destroyed');
	});

	private show(index: number): void {
		this.index = index;
		this.mainFrame.url = this.getURL();
		this.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: this.getURL() });
		this.emit('did-navigate', {}, this.getURL(), 200);
		this.emit('dom-ready');
	}

	navigate(url: string): void {
		const { code = 200, fail, hang } = this.page(url);
		this.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url });
		if (hang) return;
		if (fail) {
			this.emit('did-fail-load', {}, fail[0], fail[1], url, true);
			throw new Error(fail[1]);
		}
		this.entries = [...this.entries.slice(0, this.index + 1), { url, title: this.titles[url] ?? '' }];
		this.index = this.entries.length - 1;
		this.mainFrame.url = url;
		this.emit('did-navigate', {}, url, code);
		this.emit('page-title-updated', {}, this.getTitle());
		this.emit('dom-ready');
		this.emit('did-stop-loading');
	}

	getURL = (): string => this.entries[this.index]?.url ?? '';
	getTitle = (): string => this.entries[this.index]?.title ?? '';
	isDestroyed = (): boolean => this.destroyed;
	isCrashed = (): boolean => this.crashed;
	isLoading = (): boolean => this.loading;
	isLoadingMainFrame = (): boolean => this.loading;
	isFocused = (): boolean => this.focused;
	isCurrentlyAudible = (): boolean => this.audible;
	isAudioMuted = (): boolean => this.muted;
	setAudioMuted = (muted: boolean): void => void (this.muted = muted);
	getZoomFactor = (): number => this.zoom;
	setZoomFactor = (zoom: number): void => void (this.zoom = zoom);
	setVisualZoomLevelLimits = async (): Promise<void> => undefined;
	setWindowOpenHandler = (handler: Contents['opened']): void => void (this.opened = handler);
	isDevToolsOpened = (): boolean => this.devtools;
	openDevTools = (): void => void (this.devtools = true);
	closeDevTools = (): void => void (this.devtools = false);
	inspectElement = jest.fn();
	copyImageAt = jest.fn();
	replaceMisspelling = jest.fn();
}

export class Session extends EventEmitter {
	readonly handlers: Record<string, (...args: never[]) => unknown> = {};
	readonly setProxy = jest.fn(async () => undefined);
	readonly clearData = jest.fn(async () => undefined);
	readonly clearStorageData = jest.fn(async () => undefined);
	readonly clearCache = jest.fn(async () => undefined);
	readonly clearAuthCache = jest.fn(async () => undefined);
	readonly fetch = jest.fn(async () => new Response(null, { status: 404 }));
	readonly resolveHost = jest.fn(async () => ({ endpoints: [{ address: '203.0.113.9' }] }));
	readonly setUserAgent = jest.fn();
	readonly webRequest = {
		onBeforeRequest: (handler: never) => void (this.handlers.request = handler),
		onBeforeSendHeaders: (handler: never) => void (this.handlers.send = handler),
		onHeadersReceived: (handler: never) => void (this.handlers.receive = handler),
	};
	getUserAgent = (): string => 'Chrome';
	setPermissionRequestHandler = (handler: never): void => void (this.handlers.permission = handler);
	setPermissionCheckHandler = (handler: never): void => void (this.handlers.check = handler);
}

export const sessions = new Map<string, Session>();

const session = {
	fromPartition(partition: string): Session {
		const found = sessions.get(partition) ?? new Session();
		sessions.set(partition, found);
		return found;
	},
};

export class View {
	readonly webContents: Contents;
	readonly setBounds = jest.fn((bounds: object) => void (this.bounds = bounds));
	private bounds: object = { x: 0, y: 0, width: 0, height: 0 };
	private visible = true;
	constructor(readonly options: { webContents?: Contents; webPreferences: { partition: string } }) {
		this.webContents = options.webContents ?? new Contents(session.fromPartition(options.webPreferences.partition));
	}
	getBounds = (): object => this.bounds;
	setVisible = (visible: boolean): void => void (this.visible = visible);
	getVisible = (): boolean => this.visible;
	setBorderRadius = jest.fn();
}

export class Window extends EventEmitter {
	static all: Window[] = [];
	static next = 1;
	static getAllWindows = (): Window[] => Window.all;
	static getFocusedWindow = (): Window | null => Window.all.find((window) => window.focused) ?? null;
	static fromWebContents = (contents: object): Window | null => Window.all.find((window) => window.webContents === contents) ?? null;
	readonly id = Window.next++;
	readonly webContents: Contents;
	readonly children = new Set<View>();
	focused = false;
	visible = true;
	minimized = false;
	destroyed = false;
	bounds = { x: 0, y: 0, width: 1000, height: 700 };
	readonly contentView = {
		addChildView: (view: View): void => void this.children.add(view),
		removeChildView: (view: View): void => void this.children.delete(view),
	};
	constructor(readonly options: { webContents?: Contents } = {}) {
		super();
		this.webContents = options.webContents ?? new Contents(new Session());
		Window.all.push(this);
	}
	isDestroyed = (): boolean => this.destroyed;
	isFocused = (): boolean => this.focused;
	isVisible = (): boolean => this.visible;
	isMinimized = (): boolean => this.minimized;
	getContentBounds = (): object => this.bounds;
	setFullScreen = jest.fn();
	show = jest.fn();
	focus = jest.fn();
	restore = jest.fn();
	setBackgroundColor = jest.fn();
	close = (): void => {
		this.emit('close');
		this.destroyed = true;
		Window.all = Window.all.filter((window) => window !== this);
		this.emit('closed');
	};
}

export const electron = {
	...jest.requireActual<Record<string, unknown>>('../../../mocks/electron'),
	session,
	WebContentsView: View,
	BrowserWindow: Window,
	webContents: { fromFrame: (frame: { contents?: Contents }) => frame.contents, getAllWebContents: () => [] },
};

export const real = (contents: Contents): WebContents => contents as unknown as WebContents;
export const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
