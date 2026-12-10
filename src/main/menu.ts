import { app, BrowserWindow, Menu as ElectronMenu } from 'electron';
import { is } from '@electron-toolkit/utils';
import { loadTranslations } from './i18n';
import { openAppWindows } from './apps/app_render';
import { getWindowSize, setWindowSize } from './settings_store';
import { paneTabs } from './agent/tools/web/browser/pane';
import { WINDOW_SIZES, type WindowSize } from '../shared/window_size';
import {
	APP_FONTS,
	CHAT_TEXT_SIZES,
	ZOOM_FACTORS,
	getShortcutAccelerator,
	type AppFont,
	type ChatTextSize,
	type ZoomFactor,
} from '../shared/app_types';

interface MenuManagerCallbacks {
	onLanguageChange: (lng: string) => void;
	onNewWindow: () => void;
	getWorkspaces?: () => readonly { id: string; name: string }[];
	getWindowWorkspace?: () => string | undefined;
	onWorkspaceSelect?: (id: string) => void;
	getPersonas?: (workspaceId: string) => readonly { name: string; title: string; active: boolean; ready: boolean }[];
	onPersonaSelect?: (workspaceId: string, name: string | null) => void;
	getLockEnabled?: () => boolean;
	onLockNow?: () => void;
	onShowShortcutGuide?: () => void;
	onOpenAppDataFolder?: () => void;
	onOpenDataFolder?: () => void;
	getTrayEnabled?: () => boolean;
	onTrayEnabledChange?: (enabled: boolean) => void;
	getKeepAwake?: () => boolean;
	onKeepAwakeChange?: (enabled: boolean) => void;
	getSoundFeedbackEnabled?: () => boolean;
	onSoundFeedbackEnabledChange?: (enabled: boolean) => void;
	getFont?: () => AppFont;
	onFontChange?: (font: AppFont) => void;
	getChatTextSize?: () => ChatTextSize;
	onChatTextSizeChange?: (size: ChatTextSize) => void;
	getZoomFactor?: () => ZoomFactor;
	onZoomFactorChange?: (factor: ZoomFactor) => void;
	getTheme?: () => 'light' | 'dark' | 'system';
	onThemeChange?: (theme: 'light' | 'dark' | 'system') => void;
}

export class Menu {
	private currentLanguage = 'en';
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
		const navigate = (offset: -1 | 1): void => {
			const focusedWindow = BrowserWindow.getFocusedWindow();
			const appContents = Array.from(openAppWindows.values()).find(
				(appWindow) => appWindow.window === focusedWindow
			)?.contents;
			// With the keyboard in the browser pane's page, the keys are the browser's: the tab moves.
			const page = [...paneTabs.values()].find(
				(tab) => tab.host === focusedWindow && !tab.view.webContents.isDestroyed() && tab.view.webContents.isFocused()
			)?.view.webContents;
			const history = (page ?? appContents ?? focusedWindow?.webContents)?.navigationHistory;
			if (offset === -1 && history?.canGoBack()) history.goBack();
			if (offset === 1 && history?.canGoForward()) history.goForward();
		};
		const currentWorkspace = this.callbacks.getWindowWorkspace?.();
		const personas = currentWorkspace ? (this.callbacks.getPersonas?.(currentWorkspace) ?? []) : [];
		const choosePersona = (name: string | null): void => {
			if (currentWorkspace) this.callbacks.onPersonaSelect?.(currentWorkspace, name);
		};
		const zoom = (offset: -1 | 1): void => {
			const index = ZOOM_FACTORS.indexOf(this.callbacks.getZoomFactor?.() ?? 1) + offset;
			const factor = ZOOM_FACTORS[index];
			if (factor) this.callbacks.onZoomFactorChange?.(factor);
		};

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
			...(personas.length > 0
				? [
						{
							label: m.personas,
							submenu: [
								{
									label: m.noPersona,
									type: 'radio' as const,
									checked: !personas.some((persona) => persona.active),
									click: (): void => choosePersona(null),
								},
								{ type: 'separator' as const },
								...personas.map((persona) => ({
									label: persona.title,
									type: 'radio' as const,
									checked: persona.active,
									enabled: persona.ready || persona.active,
									click: (): void => choosePersona(persona.name),
								})),
							],
						},
					]
				: []),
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
						click: (): void => this.callbacks.onZoomFactorChange?.(1),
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
						label: m.menuBar,
						type: 'checkbox' as const,
						checked: this.callbacks.getTrayEnabled?.() ?? true,
						click: switchTray,
					},
					{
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
					{
						label: m.theme,
						submenu: [
							...(['system', 'light', 'dark'] as const).map((theme) => ({
								label: m[`${theme}Theme`],
								type: 'radio' as const,
								checked: (this.callbacks.getTheme?.() ?? 'system') === theme,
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
							checked: (this.callbacks.getFont?.() ?? 'inter') === font,
							click: (): void => this.callbacks.onFontChange?.(font),
						})),
					},
					{
						label: m.chatTextSize,
						submenu: CHAT_TEXT_SIZES.map((size) => ({
							id: `chat-text-size-${size}`,
							label: m[`chatTextSize-${size}`],
							type: 'radio' as const,
							checked: (this.callbacks.getChatTextSize?.() ?? 'medium') === size,
							click: (): void => this.callbacks.onChatTextSizeChange?.(size),
						})),
					},
					{
						label: m.windowSize,
						submenu: (Object.keys(WINDOW_SIZES) as WindowSize[]).map((size) => ({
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
						submenu: [
							{
								label: 'English',
								type: 'radio' as const,
								checked: this.currentLanguage === 'en',
								click: (): void => switchLanguage('en'),
							},
							{
								label: 'Italiano',
								type: 'radio' as const,
								checked: this.currentLanguage === 'it',
								click: (): void => switchLanguage('it'),
							},
						],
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
						submenu: [
							{
								label: 'English',
								type: 'radio' as const,
								checked: this.currentLanguage === 'en',
								click: (): void => switchLanguage('en'),
							},
							{
								label: 'Italiano',
								type: 'radio' as const,
								checked: this.currentLanguage === 'it',
								click: (): void => switchLanguage('it'),
							},
						],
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
