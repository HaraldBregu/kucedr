import { app, BrowserWindow, Menu as ElectronMenu } from 'electron';
import { is } from '@electron-toolkit/utils';
import { FOLLOWING_WINDOWS, type FollowingWindow, type Follows } from '../shared/follows';
import { loadTranslations } from './i18n';
import { openAppWindows } from './apps/app_render';
import { getWindowSize, setWindowSize } from './settings_store';
import { forward } from './agent/tools/web/browser/forward';
import { paneTabs, paneWindows, type BrowserTab } from './agent/tools/web/browser/pane';
import { zoom as zoomPage } from './agent/tools/web/browser/zoom';
import { WINDOW_SIZES, type WindowSize } from '../shared/window_size';
import {
	APP_FONTS,
	APP_LANGUAGE_NAMES,
	APP_LANGUAGES,
	APP_SETTING_DEFAULTS,
	CHAT_TEXT_SIZES,
	ZOOM_FACTORS,
	getShortcutAccelerator,
	type AppFont,
	type ChatTextSize,
	type ShortcutId,
	type ZoomFactor,
} from '../shared/app_types';

interface MenuManagerCallbacks {
	onLanguageChange: (lng: string) => void;
	onNewWindow: () => void;
	getWorkspaces?: () => readonly { id: string; name: string }[];
	getWindowWorkspace?: () => string | undefined;
	onWorkspaceSelect?: (id: string) => void;
	onBrowse?: (id: ShortcutId) => void;
	getLockEnabled?: () => boolean;
	onLockNow?: () => void;
	onShowShortcutGuide?: () => void;
	onOpenAppDataFolder?: () => void;
	onOpenDataFolder?: () => void;
	getTrayEnabled?: () => boolean;
	onTrayEnabledChange?: (enabled: boolean) => void;
	getFollows?: (window: FollowingWindow) => boolean;
	onFollowsChange?: (follows: Follows) => void;
	getKeepAwake?: () => boolean;
	onKeepAwakeChange?: (enabled: boolean) => void;
	getMicrophoneMenu?: (language: string) => Electron.MenuItemConstructorOptions;
	getSoundFeedbackEnabled?: () => boolean;
	onSoundFeedbackEnabledChange?: (enabled: boolean) => void;
	getFont?: () => AppFont;
	onFontChange?: (font: AppFont) => void;
	getChatFullWidth?: () => boolean;
	onChatFullWidthChange?: (enabled: boolean) => void;
	getChatTextSize?: () => ChatTextSize;
	onChatTextSizeChange?: (size: ChatTextSize) => void;
	getZoomFactor?: () => ZoomFactor;
	onZoomFactorChange?: (factor: ZoomFactor) => void;
	getTheme?: () => 'light' | 'dark' | 'system';
	onThemeChange?: (theme: 'light' | 'dark' | 'system') => void;
}

export class Menu {
	private currentLanguage: string = APP_SETTING_DEFAULTS.language;
	private callbacks: MenuManagerCallbacks;
	constructor(callbacks: MenuManagerCallbacks) {
		this.callbacks = callbacks;
	}

	create(): void {
		this.buildMenu();
	}

	updateLanguage(lng: string): void {
		this.currentLanguage = lng;
		this.buildMenu();
	}

	private buildMenu(): void {
		const isMac = process.platform === 'darwin';
		const m = loadTranslations(this.currentLanguage, 'menu');

		const switchLanguage = (lng: string): void => {
			this.currentLanguage = lng;
			this.buildMenu();
			this.callbacks.onLanguageChange(lng);
		};
		const languageItems = APP_LANGUAGES.map((language) => ({
			label: APP_LANGUAGE_NAMES[language],
			type: 'radio' as const,
			checked: this.currentLanguage === language,
			click: (): void => switchLanguage(language),
		}));
		const switchTray = (): void => {
			this.callbacks.onTrayEnabledChange?.(!(this.callbacks.getTrayEnabled?.() ?? true));
			this.buildMenu();
		};
		const switchKeepAwake = (): void => {
			this.callbacks.onKeepAwakeChange?.(!(this.callbacks.getKeepAwake?.() ?? false));
			this.buildMenu();
		};
		const switchSoundFeedback = (): void => {
			this.callbacks.onSoundFeedbackEnabledChange?.(
				!(this.callbacks.getSoundFeedbackEnabled?.() ?? false)
			);
			this.buildMenu();
		};
		const switchTheme = (theme: 'light' | 'dark' | 'system'): void => {
			this.callbacks.onThemeChange?.(theme);
			this.buildMenu();
		};
		// With the keyboard in the browser pane's page, the keys are the browser's.
		const pageTab = (): BrowserTab | undefined => {
			const focusedWindow = BrowserWindow.getFocusedWindow();
			return [...paneTabs.values()].find(
				(tab) => tab.host === focusedWindow && !tab.view.webContents.isDestroyed() && tab.view.webContents.isFocused()
			);
		};
		const navigate = (offset: -1 | 1): void => {
			const focusedWindow = BrowserWindow.getFocusedWindow();
			const appContents = Array.from(openAppWindows.values()).find(
				(appWindow) => appWindow.window === focusedWindow
			)?.contents;
			const history = (pageTab()?.view.webContents ?? appContents ?? focusedWindow?.webContents)?.navigationHistory;
			if (offset === -1 && history?.canGoBack()) history.goBack();
			if (offset === 1 && history?.canGoForward()) history.goForward();
		};
		const currentWorkspace = this.callbacks.getWindowWorkspace?.();
		const zoom = (offset: -1 | 1): void => {
			const tab = pageTab();
			if (tab) return zoomPage(tab, offset === 1 ? 'in' : 'out');
			const index = ZOOM_FACTORS.indexOf(this.callbacks.getZoomFactor?.() ?? 1) + offset;
			const factor = ZOOM_FACTORS[index];
			if (factor) this.callbacks.onZoomFactorChange?.(factor);
		};
		const resetZoom = (): void => {
			const tab = pageTab();
			if (tab) zoomPage(tab, 'reset');
			else this.callbacks.onZoomFactorChange?.(1);
		};
		const { keys } = (
			loadTranslations(this.currentLanguage, 'main') as unknown as {
				settings: { shortcuts: { keys: Record<ShortcutId, string> } };
			}
		).settings.shortcuts;
		const inBrowser = [...paneWindows.values()].some((win) => win.isFocused());
		const browse = (id: ShortcutId): Electron.MenuItemConstructorOptions => ({
			label: keys[id],
			accelerator: getShortcutAccelerator(id),
			enabled: inBrowser || currentWorkspace !== undefined,
			click: (_item, _window, { triggeredByAccelerator, ctrlKey, metaKey }): void => {
				const host = pageTab()?.host;
				if (host) void forward(host, { id });
				else if (!triggeredByAccelerator || (!ctrlKey && !metaKey && id !== 'browserInspect'))
					this.callbacks.onBrowse?.(id);
			},
		});

		const template: Electron.MenuItemConstructorOptions[] = [
			...(isMac
				? [
						{
							label: app.name,
							submenu: [
								{ label: m.about, role: 'about' as const },
								{ type: 'separator' as const },
								{ label: m.services, role: 'services' as const },
								{ type: 'separator' as const },
								{ label: m.hide, role: 'hide' as const },
								{ label: m.hideOthers, role: 'hideOthers' as const },
								{ label: m.unhide, role: 'unhide' as const },
								{ type: 'separator' as const },
								{ label: m.quit, role: 'quit' as const },
							],
						},
					]
				: []),
			{
				label: m.file,
				submenu: [
					{
						label: m.newWindow,
						accelerator: getShortcutAccelerator('newWindow'),
						click: (): void => {
							this.callbacks.onNewWindow();
						},
					},
					{
						label: m.lockNow,
						accelerator: getShortcutAccelerator('lockNow'),
						enabled: this.callbacks.getLockEnabled?.() ?? false,
						click: (): void => this.callbacks.onLockNow?.(),
					},
					isMac
						? { label: m.close, role: 'close' as const }
						: { label: m.quit, role: 'quit' as const, accelerator: 'CmdOrCtrl+Q' },
				],
			},
			{
				label: m.workspace,
				submenu: (this.callbacks.getWorkspaces?.() ?? []).map((workspace) => ({
					label: workspace.name,
					type: 'checkbox' as const,
					checked: workspace.id === currentWorkspace,
					enabled: currentWorkspace !== undefined,
					click: (): void => this.callbacks.onWorkspaceSelect?.(workspace.id),
				})),
			},
			{
				label: m.edit,
				submenu: [
					{ label: m.undo, role: 'undo' as const },
					{ label: m.redo, role: 'redo' as const },
					{ type: 'separator' as const },
					{ label: m.cut, role: 'cut' as const },
					{ label: m.copy, role: 'copy' as const },
					{ label: m.paste, role: 'paste' as const },
					{ label: m.selectAll, role: 'selectAll' as const },
				],
			},
			{
				label: m.view,
				submenu: [
					...(isMac
						? [
								{ label: m.back, accelerator: getShortcutAccelerator('back'), click: (): void => navigate(-1) },
								{ label: m.forward, accelerator: getShortcutAccelerator('forward'), click: (): void => navigate(1) },
								{ type: 'separator' as const },
							]
						: []),
					{ label: m.reload, role: 'reload' as const },
					{ label: m.forceReload, role: 'forceReload' as const },
					{ type: 'separator' as const },
					{
						label: m.actualSize,
						accelerator: getShortcutAccelerator('zoomReset'),
						click: resetZoom,
					},
					{ label: m.zoomIn, accelerator: getShortcutAccelerator('zoomIn'), click: (): void => zoom(1) },
					{
						label: m.zoomIn,
							accelerator: getShortcutAccelerator('zoomIn', true),
						visible: false,
						click: (): void => zoom(1),
					},
					{ label: m.zoomOut, accelerator: getShortcutAccelerator('zoomOut'), click: (): void => zoom(-1) },
					...(isMac
						? []
						: [
								{ type: 'separator' as const },
								{ label: m.toggleFullscreen, role: 'togglefullscreen' as const },
							]),
				],
			},
			{
				label: m.browser,
				submenu: [
					browse('browserNewTab'),
					browse('browserReopenTab'),
					{ type: 'separator' as const },
					browse('browserAddress'),
					browse('browserFind'),
					browse('browserFindNext'),
					browse('browserFindPrevious'),
					{ type: 'separator' as const },
					browse('browserBookmark'),
					browse('browserSave'),
					browse('browserPrint'),
					{ type: 'separator' as const },
					browse('browserInspect'),
				],
			},
			{
				label: m.settings,
				submenu: [
					{
						label: m.openAppData,
						click: (): void => this.callbacks.onOpenAppDataFolder?.(),
					},
					{
						label: m.openData,
						click: (): void => this.callbacks.onOpenDataFolder?.(),
					},
					{ type: 'separator' as const },
					{
						id: 'menu-bar',
						label: m.menuBar,
						type: 'checkbox' as const,
						checked: this.callbacks.getTrayEnabled?.() ?? true,
						click: switchTray,
					},
					...FOLLOWING_WINDOWS.map((window) => ({
						id: `${window}-follows`,
						label: m[`${window}Follows`],
						type: 'checkbox' as const,
						checked: this.callbacks.getFollows?.(window) ?? false,
						click: ({ checked }: Electron.MenuItem): void => this.callbacks.onFollowsChange?.({ window, enabled: checked }),
					})),
					{
						id: 'keep-awake',
						label: m.keepAwake,
						type: 'checkbox' as const,
						checked: this.callbacks.getKeepAwake?.() ?? false,
						click: switchKeepAwake,
					},
					{
						id: 'sound-feedback',
						label: m.soundFeedback,
						type: 'checkbox' as const,
						checked: this.callbacks.getSoundFeedbackEnabled?.() ?? false,
						click: switchSoundFeedback,
					},
					...(this.callbacks.getMicrophoneMenu ? [this.callbacks.getMicrophoneMenu(this.currentLanguage)] : []),
					{
						label: m.theme,
						submenu: [
							...(['system', 'light', 'dark'] as const).map((theme) => ({
								id: `theme-${theme}`,
								label: m[`${theme}Theme`],
								type: 'radio' as const,
								checked: (this.callbacks.getTheme?.() ?? APP_SETTING_DEFAULTS.theme) === theme,
								click: (): void => switchTheme(theme),
							})),
						],
					},
					{
						label: m.font,
						submenu: APP_FONTS.map((font) => ({
							id: `font-${font}`,
							label: m[`font-${font}`],
							type: 'radio' as const,
							checked: (this.callbacks.getFont?.() ?? APP_SETTING_DEFAULTS.font) === font,
							click: (): void => this.callbacks.onFontChange?.(font),
						})),
					},
					{
						label: m.chatTextSize,
						submenu: CHAT_TEXT_SIZES.map((size) => ({
							id: `chat-text-size-${size}`,
							label: m[`chatTextSize-${size}`],
							type: 'radio' as const,
							checked: (this.callbacks.getChatTextSize?.() ?? APP_SETTING_DEFAULTS.chatTextSize) === size,
							click: (): void => this.callbacks.onChatTextSizeChange?.(size),
						})),
					},
					{
						id: 'chat-full-width',
						label: m.chatFullWidth,
						type: 'checkbox' as const,
						checked: this.callbacks.getChatFullWidth?.() ?? APP_SETTING_DEFAULTS.chatFullWidth,
						click: (item: Electron.MenuItem): void => this.callbacks.onChatFullWidthChange?.(item.checked),
					},
					{
						label: m.windowSize,
						submenu: (Object.keys(WINDOW_SIZES) as WindowSize[]).map((size) => ({
							id: `window-size-${size}`,
							label: size.replace('x', '×'),
							type: 'radio' as const,
							checked: getWindowSize() === size,
							click: (): void => {
								const win = BrowserWindow.getFocusedWindow();
								if (!win) return;
								if (win.isMaximized()) win.unmaximize();
								const { width, height } = WINDOW_SIZES[size];
								win.setSize(width, height, true);
								setWindowSize(size);
							},
						})),
					},
					{
						label: m.language,
						submenu: languageItems,
					},
				],
			},
			{
				label: m.window,
				submenu: [
					{ label: m.minimize, role: 'minimize' as const },
					...(isMac
						? [{ type: 'separator' as const }, { label: m.front, role: 'front' as const }]
						: [{ label: m.close, role: 'close' as const }]),
				],
			},
			{
				label: m.help,
				submenu: [
					{
						label: m.keyboardShortcuts,
						click: (): void => this.callbacks.onShowShortcutGuide?.(),
					},
				],
			},
			{
				label: m.developer,
				visible: is.dev,
				submenu: [
					{
						label: m.language,
						submenu: languageItems,
					},
					{ type: 'separator' as const },
					{
						label: m.showConsole,
						accelerator: 'CmdOrCtrl+Shift+I',
						click: (): void => {
							const win = BrowserWindow.getFocusedWindow();
							if (win) win.webContents.toggleDevTools();
						},
					},
					{
						label: m.refresh,
						accelerator: 'CmdOrCtrl+R',
						click: (): void => {
							const win = BrowserWindow.getFocusedWindow();
							if (win) win.webContents.reload();
						},
					},
				],
			},
		];

		const menu = ElectronMenu.buildFromTemplate(template);
		ElectronMenu.setApplicationMenu(menu);
	}
}
