import { listThemes } from '../plugins/themes';
import type { ThemeSelection } from '../../shared/plugin_types';
import {
	app,
	BrowserWindow,
	clipboard,
	ClipboardItem,
	dialog,
	desktopCapturer,
	ipcMain,
	Menu,
	nativeImage,
	Notification,
	nativeTheme,
	shell,
	systemPreferences,
	type IpcMainInvokeEvent,
} from 'electron';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { copyFile, cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { currentWorkspace } from '../workspaces/current';
import { memoryFor } from '../memory/for';
import { isAnonymous } from '../agent/session/session_is_anonymous';
import { isUuid } from '../agent/session/session_is_uuid';
import { setAnonymous } from '../agent/session/session_set_anonymous';
import { userDataLocation } from '../shared/user_data_location';
import { isUncPath } from '../shared/unc';
import type { IpcModule } from './core/module';
import type { EventBus } from '../event_bus';
import type {
	MicrophonePermissionSettings,
	MicrophoneSystemPermissionStatus,
	CameraPermissionSettings,
	CameraSystemPermissionStatus,
	SystemPreferencePaneId,
	AppLanguage,
	AppTheme,
	AppThemeData,
	AppThemeColors,
	UpdateChannel,
	VoiceAgentAppearance,
	WorkspaceReader,
	ChatTextSize,
	AppFont,
	ZoomFactor,
} from '../../shared/app_types';
import { workspaceFileType } from '../../shared/workspace';
import { wrapIpcHandler, wrapSimpleHandler } from './core/error_handler';
import { setKeepAwake as applyKeepAwake } from '../keep_awake';
import { exportDocument } from '../export';
import { autoUpdater, availableUpdateVersion } from '../updater';
import {
	getTrayEnabled as getStoredTrayEnabled,
	setTrayEnabled as setStoredTrayEnabled,
	getKeepAwake as getStoredKeepAwake,
	setKeepAwake as setStoredKeepAwake,
	getSoundFeedbackEnabled as getStoredSoundFeedbackEnabled,
	setSoundFeedbackEnabled as setStoredSoundFeedbackEnabled,
	getNotificationsEnabled as getStoredNotificationsEnabled,
	setNotificationsEnabled as setStoredNotificationsEnabled,
	getKeepLess,
	setKeepLess,
	getPriceOverride,
	setPriceOverride,
	getUpdateChannel as getStoredUpdateChannel,
	getUpdatesAsked,
	setUpdateChannel as setStoredUpdateChannel,
	getChatTextSize as getStoredChatTextSize,
	setChatTextSize as setStoredChatTextSize,
	getFont,
	setFont,
	getZoomFactor as getStoredZoomFactor,
	setZoomFactor as setStoredZoomFactor,
	getWorkspaceWideContent as getStoredWorkspaceWideContent,
	getSidebarTranslucency,
	setSidebarTranslucency,
	setWorkspaceWideContent as setStoredWorkspaceWideContent,
	getWorkspaceReader as getStoredWorkspaceReader,
	setWorkspaceReader as setStoredWorkspaceReader,
	getLanguage as getStoredLanguage,
	setLanguage as setStoredLanguage,
	getSelectedTheme as getStoredSelectedTheme,
	setSelectedTheme as setStoredSelectedTheme,
	getTheme as getStoredTheme,
	setTheme as setStoredTheme,
	getMicrophoneInputId as getStoredMicrophoneInputId,
	setMicrophoneInputId as setStoredMicrophoneInputId,
	getVoiceAgentAppearance as getStoredVoiceAgentAppearance,
	setVoiceAgentAppearance as setStoredVoiceAgentAppearance,
	getLaunchState as getStoredLaunchState,
} from '../settings_store';
import { getWorkspaceImageModel, setWorkspaceImageModel, getWorkspaceModel, setWorkspaceModel, getWorkspaceVoiceModel, setWorkspaceVoiceModel, getWorkspaceModelOptions, setWorkspaceModelOption } from '../editor/store';
import { AppChannels } from '../../shared/ipc_channels_definitions';
import {
	loadMcps,
	loadModels,
	loadStorages,
	loadVectorDatabases,
	providersDir,
	refreshProviderCatalog,
	watchModels,
} from '../models';
import type { LoggerService } from '../shared';
import { validateProviderManifest } from '../../shared/providers/validation';
import type { AppRegistry } from '../apps/app_registry';
import type { AppStorage } from '../apps/app_store';
import { registerAppStoreIpc } from './app_store';
import { externalUrl } from '../external';
import { openExternal } from '../handoff';
import { unfurlUrl } from '../unfurl';
import type { ExecSandbox } from '../agent/sandbox';
import type { WindowContextManager } from '../window_context';
import { getPrivacy, requireUnrestrictedNetwork, setPrivacy } from '../privacy/state';
import { restart } from '../privacy/restart';
import { getVault, setVault } from '../vault/state';
import { getLock, lock, setLock, unlock } from '../lock/state';
import { getSites, setSites } from '../agent/sandbox/sites';
import { hidden } from '../mask/hidden';
import { getMask, setMask } from '../mask/settings';
import { listPresets } from '../presets/list';
import { listPresetOptions } from '../presets/options';
import { removePreset } from '../presets/remove';
import { savePreset } from '../presets/save';
import { setPreset } from '../presets/set';
import { remoteImage } from '../remote_image';
import { checkHelloAvailability, unlockWithHello } from '../lock/hello';
import { unlockWithTouchId } from '../lock/touch';
import { resetLock } from '../lock/reset';
import { TrustedRenderer } from './core/trusted';

export interface AppIpcDeps {
	logger: LoggerService;
	appRegistry: AppRegistry;
	appStorage: AppStorage;
	sandbox: ExecSandbox;
	windows: WindowContextManager;
}

const SYSTEM_PREFERENCE_PANES: Record<SystemPreferencePaneId, string> = {
	Accessibility: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
	ScreenCapture: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
	Camera: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera',
	Microphone: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
};

let devScreenCaptureWarmup: Promise<void> | undefined;

function warmUpDevScreenCapture(): Promise<void> {
	if (devScreenCaptureWarmup) return devScreenCaptureWarmup;
	devScreenCaptureWarmup = Promise.race([
		desktopCapturer
			.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } })
			.then(() => undefined),
		new Promise<void>((resolve) => setTimeout(resolve, 1500)),
	])
		.then(() => undefined)
		.catch(() => undefined);
	return devScreenCaptureWarmup;
}

const lightThemeColors: AppThemeColors = {
	radius: '0.75rem',
	'app-window-radius': '16px',
	'app-bg-opacity': '1',
	'app-surface-opacity': '1',
	'app-popover-opacity': '1',
	'app-sidebar-opacity': '1',
	'app-window-background-base': 'oklch(1 0 0)',
	'app-surface-background-base': 'oklch(1 0 0)',
	'app-popover-background-base': 'oklch(1 0 0)',
	'app-sidebar-background-base': 'oklch(0.985 0 0)',
	'app-window-border': 'transparent',
	'app-window-background':
		'color-mix(in srgb, var(--app-window-background-base) calc(var(--app-bg-opacity) * 100%), transparent)',
	'app-surface-background':
		'color-mix(in srgb, var(--app-surface-background-base) calc(var(--app-surface-opacity) * 100%), transparent)',
	'app-popover-background':
		'color-mix(in srgb, var(--app-popover-background-base) calc(var(--app-popover-opacity) * 100%), transparent)',
	'app-sidebar-background':
		'color-mix(in srgb, var(--app-sidebar-background-base) calc(var(--app-sidebar-opacity) * 100%), transparent)',
	'app-scrollbar-track': 'transparent',
	'app-scrollbar-thumb': 'color-mix(in srgb, var(--muted-foreground) 34%, transparent)',
	'app-scrollbar-thumb-hover': 'color-mix(in srgb, var(--muted-foreground) 52%, transparent)',
	background: 'oklch(1 0 0)',
	foreground: 'oklch(0.145 0 0)',
	card: 'oklch(0.985 0 0)',
	'card-foreground': 'oklch(0.145 0 0)',
	popover: 'oklch(1 0 0)',
	'popover-foreground': 'oklch(0.145 0 0)',
	primary: 'oklch(0.205 0 0)',
	'chart-1': 'oklch(0.646 0.222 41.116)',
	'chart-2': 'oklch(0.6 0.118 184.704)',
	'chart-3': 'oklch(0.398 0.07 227.392)',
	'chart-4': 'oklch(0.828 0.189 84.429)',
	'chart-5': 'oklch(0.769 0.188 70.08)',
	'primary-foreground': 'oklch(0.985 0 0)',
	secondary: 'oklch(0.97 0 0)',
	'secondary-foreground': 'oklch(0.205 0 0)',
	muted: 'oklch(0.97 0 0)',
	'muted-foreground': 'oklch(0.556 0 0)',
	accent: 'oklch(0.97 0 0)',
	'accent-foreground': 'oklch(0.205 0 0)',
	destructive: 'oklch(0.577 0.245 27.325)',
	'destructive-foreground': 'oklch(1 0 0)',
	border: 'oklch(0.922 0 0)',
	input: 'oklch(0.922 0 0)',
	ring: 'oklch(0.556 0 0)',
	sidebar: 'oklch(0.985 0 0)',
	'sidebar-foreground': 'oklch(0.145 0 0)',
	'sidebar-primary': 'oklch(0.205 0 0)',
	'sidebar-primary-foreground': 'oklch(0.985 0 0)',
	'sidebar-accent': 'oklch(0.97 0 0)',
	'sidebar-accent-foreground': 'oklch(0.205 0 0)',
	'sidebar-border': 'oklch(0.922 0 0)',
	'sidebar-ring': 'oklch(0.556 0 0)',
	surface: 'var(--app-surface-background)',
	'surface-foreground': 'var(--foreground)',
	code: 'var(--surface)',
	'code-foreground': 'var(--surface-foreground)',
	'code-highlight': 'oklch(0.97 0 0)',
	'code-number': 'oklch(0.556 0 0)',
	selection: 'oklch(0.205 0 0)',
	'selection-foreground': 'oklch(0.985 0 0)',
	link: 'oklch(0.205 0 0)',
	'link-on-primary': 'oklch(0.78 0.12 254)',
	command: 'oklch(0.45 0.18 300)',
	'font-sans': "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
	'font-serif': 'var(--font-sans)',
	'font-mono': 'var(--font-sans)',
	'shadow-x': '0px',
	'shadow-y': '0px',
	'shadow-blur': '0px',
	'shadow-spread': '0px',
	'shadow-opacity': '0',
	'shadow-color': 'hsl(0 0% 0%)',
	'tracking-normal': '0em',
	spacing: '0.25rem',
	'shadow-2xs': '0px 0px 0px 0px hsl(0 0% 0% / 0.00)',
	'shadow-xs': '0px 0px 0px 0px hsl(0 0% 0% / 0.00)',
	'shadow-sm': '0px 0px 0px 0px hsl(0 0% 0% / 0.00), 0px 1px 2px -1px hsl(0 0% 0% / 0.00)',
	shadow: '0px 0px 0px 0px hsl(0 0% 0% / 0.00), 0px 1px 2px -1px hsl(0 0% 0% / 0.00)',
	'shadow-md': '0px 0px 0px 0px hsl(0 0% 0% / 0.00), 0px 2px 4px -1px hsl(0 0% 0% / 0.00)',
	'shadow-lg': '0px 0px 0px 0px hsl(0 0% 0% / 0.00), 0px 4px 6px -1px hsl(0 0% 0% / 0.00)',
	'shadow-xl': '0px 0px 0px 0px hsl(0 0% 0% / 0.00), 0px 8px 10px -1px hsl(0 0% 0% / 0.00)',
	'shadow-2xl': '0px 0px 0px 0px hsl(0 0% 0% / 0.00)',
};

const darkThemeColors: AppThemeColors = {
	...lightThemeColors,
	'app-window-background-base': 'oklch(0 0 0)',
	'app-surface-background-base': '#141414',
	'app-popover-background-base': 'oklch(0.1800 0 0)',
	'app-sidebar-background-base': '#1c1c1c',
	'app-window-background':
		'color-mix(in oklch, var(--app-window-background-base) calc(var(--app-bg-opacity) * 100%), transparent)',
	'app-surface-background':
		'color-mix(in oklch, var(--app-surface-background-base) calc(var(--app-surface-opacity) * 100%), transparent)',
	'app-popover-background':
		'color-mix(in oklch, var(--app-popover-background-base) calc(var(--app-popover-opacity) * 100%), transparent)',
	'app-sidebar-background':
		'color-mix(in oklch, var(--app-sidebar-background-base) calc(var(--app-sidebar-opacity) * 100%), transparent)',
	'app-window-border': 'var(--border)',
	'app-scrollbar-track': 'transparent',
	'app-scrollbar-thumb': 'color-mix(in oklch, var(--foreground) 24%, transparent)',
	'app-scrollbar-thumb-hover': 'color-mix(in oklch, var(--foreground) 38%, transparent)',
	foreground: 'oklch(1 0 0)',
	'card-foreground': 'oklch(1 0 0)',
	'popover-foreground': 'oklch(1 0 0)',
	primary: 'oklch(1 0 0)',
	'chart-1': 'oklch(0.8100 0.1700 75.3500)',
	'chart-2': 'oklch(0.5800 0.2100 260.8400)',
	'chart-3': 'oklch(0.5600 0 0)',
	'chart-4': 'oklch(0.4400 0 0)',
	'chart-5': 'oklch(0.9200 0 0)',
	'primary-foreground': 'oklch(0 0 0)',
	secondary: 'oklch(0.2500 0 0)',
	'secondary-foreground': 'oklch(1 0 0)',
	muted: 'oklch(0.2300 0 0)',
	'muted-foreground': 'oklch(0.7200 0 0)',
	accent: 'oklch(0.3200 0 0)',
	'accent-foreground': 'oklch(1 0 0)',
	destructive: 'oklch(0.6900 0.2000 23.9100)',
	'destructive-foreground': 'oklch(0 0 0)',
	border: 'oklch(0.2600 0 0)',
	input: 'oklch(0.3200 0 0)',
	ring: 'oklch(0.7200 0 0)',
	'sidebar-foreground': 'oklch(1 0 0)',
	'sidebar-primary': 'oklch(1 0 0)',
	'sidebar-primary-foreground': 'oklch(0 0 0)',
	'sidebar-accent': 'oklch(0.3200 0 0)',
	'sidebar-accent-foreground': 'oklch(1 0 0)',
	'sidebar-border': 'oklch(0.3200 0 0)',
	'sidebar-ring': 'oklch(0.7200 0 0)',
	'surface-foreground': 'oklch(0.708 0 0)',
	'code-highlight': 'oklch(0.28 0 0)',
	'code-number': 'oklch(0.708 0 0)',
	selection: 'oklch(0.922 0 0)',
	'selection-foreground': 'oklch(0.205 0 0)',
	link: 'oklch(0.708 0 0)',
	'link-on-primary': 'oklch(0.45 0.18 254)',
	command: 'oklch(0.68 0.15 300)',
	background: '#141414',
	card: '#1c1c1c',
	popover: 'oklch(0.1800 0 0)',
	sidebar: '#1c1c1c',
};

const lightContrastColors: AppThemeColors = {
	'muted-foreground': 'oklch(0.4 0 0)',
	border: 'oklch(0.45 0 0)',
	input: 'oklch(0.45 0 0)',
	ring: 'oklch(0.2 0 0)',
	'sidebar-border': 'oklch(0.45 0 0)',
	'sidebar-ring': 'oklch(0.2 0 0)',
};

const darkContrastColors: AppThemeColors = {
	'muted-foreground': 'oklch(0.88 0 0)',
	border: 'oklch(0.7 0 0)',
	input: 'oklch(0.7 0 0)',
	ring: 'oklch(0.95 0 0)',
	'sidebar-border': 'oklch(0.7 0 0)',
	'sidebar-ring': 'oklch(0.95 0 0)',
};

function getThemeData(): AppThemeData {
	const isDark = nativeTheme.shouldUseDarkColors;
	const contrast = nativeTheme.shouldUseHighContrastColors ? (isDark ? darkContrastColors : lightContrastColors) : {};
	const selection = getStoredSelectedTheme();
	const selected = listThemes().find(
		(item) => item.enabled && item.plugin.id === selection?.pluginId && item.id === selection?.themeId
	);
	return {
		themeMode: getStoredTheme(),
		isDark,
		colors: {
			...(isDark ? darkThemeColors : lightThemeColors),
			...contrast,
			...(selected ? (isDark ? selected.dark : selected.light) : {}),
			'sidebar-translucency-opacity': getSidebarTranslucency() ? '0.2' : '1',
		},
	};
}

function getMicrophoneSystemStatus(): MicrophoneSystemPermissionStatus {
	if (process.platform !== 'darwin') return 'unknown';

	try {
		return systemPreferences.getMediaAccessStatus('microphone');
	} catch {
		return 'unknown';
	}
}

function canRequestMicrophoneAccess(status: MicrophoneSystemPermissionStatus): boolean {
	return process.platform === 'darwin' && status === 'not-determined';
}

function microphoneSettings(): MicrophonePermissionSettings {
	const systemStatus = getMicrophoneSystemStatus();
	return {
		enabled: true,
		systemStatus,
		canRequest: canRequestMicrophoneAccess(systemStatus),
	};
}

function getCameraSystemStatus(): CameraSystemPermissionStatus {
	if (process.platform !== 'darwin') return 'unknown';
	try {
		return systemPreferences.getMediaAccessStatus('camera');
	} catch {
		return 'unknown';
	}
}

function canRequestCameraAccess(status: CameraSystemPermissionStatus): boolean {
	return process.platform === 'darwin' && status === 'not-determined';
}

function cameraSettings(): CameraPermissionSettings {
	const systemStatus = getCameraSystemStatus();
	return {
		enabled: true,
		systemStatus,
		canRequest: canRequestCameraAccess(systemStatus),
	};
}

function readProviderFile(dir: string, file: string): unknown {
	const filePath = path.join(dir, file);
	if (!existsSync(filePath)) return undefined;
	try {
		return JSON.parse(readFileSync(filePath, 'utf-8'));
	} catch {
		throw new Error(`Invalid provider format: ${file} is not valid JSON.`);
	}
}

async function uploadProvider(
	event: IpcMainInvokeEvent,
	onCatalogChange: () => void
): Promise<string | null> {
	const window = BrowserWindow.fromWebContents(event.sender);
	const options: Electron.OpenDialogOptions = { properties: ['openDirectory'] };
	const result = window
		? await dialog.showOpenDialog(window, options)
		: await dialog.showOpenDialog(options);
	const source = result.filePaths[0];
	if (result.canceled || !source) return null;

	const manifest = readProviderFile(source, 'manifest.json');
	if (manifest === undefined) {
		throw new Error('Selected folder is not a provider (missing manifest.json).');
	}
	const errors = validateProviderManifest(manifest);
	if (errors.length > 0) {
		throw new Error(`Invalid provider format: ${errors.join(' ')}`);
	}

	const name = path.basename(source);
	await mkdir(providersDir(), { recursive: true });
	await cp(source, path.join(providersDir(), name), { recursive: true });
	onCatalogChange();
	return name;
}

async function openPathOrThrow(target: string): Promise<void> {
	const error = await shell.openPath(target);
	if (error) {
		throw new Error(error);
	}
}

async function saveImageAs(imagePath: string, window: BrowserWindow | null): Promise<void> {
	const options = { defaultPath: path.basename(imagePath) };
	const result = window
		? await dialog.showSaveDialog(window, options)
		: await dialog.showSaveDialog(options);
	if (result.canceled || !result.filePath) return;
	await copyFile(imagePath, result.filePath);
}

function validatedAgentImagePath(requestedPath: string): string {
	const roots = isUncPath(requestedPath) ? [] : [currentWorkspace().files, currentWorkspace().library];
	for (const root of roots) {
		try {
			const realRoot = realpathSync(path.resolve(root));
			const real = realpathSync(path.resolve(root, requestedPath));
			if (
				real.startsWith(realRoot + path.sep) &&
				workspaceFileType(real).kind === 'image' &&
				statSync(real).isFile()
			)
				return real;
		} catch {
			// Root or file missing under this root; try the next one.
		}
	}
	throw new Error('Image path must be an image file inside the agent or library data directory.');
}

function showImageContextMenu(event: IpcMainInvokeEvent, requestedPath: string): void {
	const imagePath = validatedAgentImagePath(requestedPath);
	const window = BrowserWindow.fromWebContents(event.sender);
	const menu = Menu.buildFromTemplate([
		{ label: 'Open', click: () => void shell.openPath(imagePath) },
		{ label: 'Open File Location', click: () => shell.showItemInFolder(imagePath) },
		{ type: 'separator' },
		{
			label: 'Copy Image',
			click: () =>
				void clipboard.write([
					new ClipboardItem({
						'image/png': new Blob([new Uint8Array(nativeImage.createFromPath(imagePath).toPNG())], {
							type: 'image/png',
						}),
					}),
				]),
		},
		{ label: 'Copy Path', click: () => clipboard.writeText(imagePath) },
		{ type: 'separator' },
		{ label: 'Save As…', click: () => void saveImageAs(imagePath, window) },
	]);
	menu.popup(window ? { window } : {});
}

function validatedAudioPath(requestedPath: string): string {
	const roots = isUncPath(requestedPath) ? [] : [currentWorkspace().files, currentWorkspace().library, path.resolve(userDataLocation(), 'sound')];
	for (const root of roots) {
		try {
			const realRoot = realpathSync(path.resolve(root));
			const real = realpathSync(path.resolve(root, requestedPath));
			if (
				real.startsWith(realRoot + path.sep) &&
				(workspaceFileType(real).kind === 'audio' ||
					path.extname(real).toLowerCase() === '.webm') &&
				statSync(real).isFile()
			)
				return real;
		} catch {
			// Root or file missing under this root; try the next one.
		}
	}
	throw new Error('Audio path must be an audio file inside the agent or sound data directory.');
}

function showAudioContextMenu(event: IpcMainInvokeEvent, requestedPath: string): void {
	const audioPath = validatedAudioPath(requestedPath);
	const window = BrowserWindow.fromWebContents(event.sender);
	const menu = Menu.buildFromTemplate([
		{ label: 'Open', click: () => void shell.openPath(audioPath) },
		{ label: 'Open File Location', click: () => shell.showItemInFolder(audioPath) },
		{ type: 'separator' },
		{ label: 'Copy Path', click: () => clipboard.writeText(audioPath) },
		{ type: 'separator' },
		{ label: 'Save As…', click: () => void saveImageAs(audioPath, window) },
	]);
	menu.popup(window ? { window } : {});
}

function validatedVideoPath(requestedPath: string): string {
	const roots = isUncPath(requestedPath) ? [] : [currentWorkspace().files, currentWorkspace().library, path.resolve(userDataLocation(), 'video')];
	for (const root of roots) {
		try {
			const realRoot = realpathSync(path.resolve(root));
			const real = realpathSync(path.resolve(root, requestedPath));
			if (real.startsWith(realRoot + path.sep) && workspaceFileType(real).kind === 'video')
				return real;
		} catch {
			// Root or file missing under this root; try the next one.
		}
	}
	throw new Error('Video path must be a video file inside the agent or video data directory.');
}

function showVideoContextMenu(event: IpcMainInvokeEvent, requestedPath: string): void {
	const videoPath = validatedVideoPath(requestedPath);
	const window = BrowserWindow.fromWebContents(event.sender);
	const menu = Menu.buildFromTemplate([
		{ label: 'Open', click: () => void shell.openPath(videoPath) },
		{ label: 'Open File Location', click: () => shell.showItemInFolder(videoPath) },
		{ type: 'separator' },
		{ label: 'Copy Path', click: () => clipboard.writeText(videoPath) },
		{ type: 'separator' },
		{ label: 'Save As…', click: () => void saveImageAs(videoPath, window) },
	]);
	menu.popup(window ? { window } : {});
}

export class AppIpc implements IpcModule {
	readonly name = 'app';

	register({ logger, appRegistry, appStorage, sandbox, windows }: AppIpcDeps, eventBus: EventBus): void {
		registerAppStoreIpc({ appRegistry, appStorage });
		const trusted = new TrustedRenderer(windows, appRegistry);
		const wrapTrustedHandler = <TArgs extends unknown[], TResult>(
			handler: (...args: TArgs) => Promise<TResult> | TResult,
			handlerName: string
		) =>
			wrapIpcHandler((event, ...args: TArgs) => {
				trusted.assert(event);
				return handler(...args);
			}, handlerName);
		let currentThemeData: AppThemeData = getThemeData();
		const emitThemeChangeEvent = (): void => {
			const nextThemeData: AppThemeData = getThemeData();
			if (
				nextThemeData.themeMode === currentThemeData.themeMode &&
				nextThemeData.isDark === currentThemeData.isDark &&
				JSON.stringify(nextThemeData.colors) === JSON.stringify(currentThemeData.colors)
			) {
				return;
			}
			currentThemeData = nextThemeData;
			eventBus.broadcast(AppChannels.themeModeChanged, nextThemeData);
		};
		nativeTheme.on('updated', emitThemeChangeEvent);
		ipcMain.handle(AppChannels.getSidebarTranslucency, wrapSimpleHandler(() => getSidebarTranslucency(), AppChannels.getSidebarTranslucency));
		ipcMain.handle(AppChannels.setSidebarTranslucency, wrapTrustedHandler((enabled: boolean) => {
			setSidebarTranslucency(enabled);
			emitThemeChangeEvent();
		}, AppChannels.setSidebarTranslucency));
		eventBus.on('plugins:changed', emitThemeChangeEvent);
		ipcMain.handle(AppChannels.themes, wrapTrustedHandler(() => listThemes(), AppChannels.themes));
		ipcMain.handle(
			AppChannels.getSelectedTheme,
			wrapTrustedHandler(() => getStoredSelectedTheme(), AppChannels.getSelectedTheme)
		);
		ipcMain.handle(
			AppChannels.setSelectedTheme,
			wrapTrustedHandler((selection: ThemeSelection | null) => {
				if (
					selection !== null &&
					!listThemes().some(
						(item) => item.enabled && item.plugin.id === selection.pluginId && item.id === selection.themeId
					)
				) throw new Error('Theme is unavailable.');
				setStoredSelectedTheme(selection);
				emitThemeChangeEvent();
			}, AppChannels.setSelectedTheme)
		);

		// Open application data folder in system file explorer
		ipcMain.handle(
			AppChannels.openAppDataFolder,
			wrapTrustedHandler(async () => {
				await openPathOrThrow(app.getPath('userData'));
			}, AppChannels.openAppDataFolder)
		);

		ipcMain.handle(AppChannels.getPrivacy, wrapTrustedHandler(getPrivacy, AppChannels.getPrivacy));
		ipcMain.handle(AppChannels.setPrivacy, wrapTrustedHandler(setPrivacy, AppChannels.setPrivacy));
		ipcMain.handle(AppChannels.restart, wrapTrustedHandler(restart, AppChannels.restart));
		ipcMain.handle(AppChannels.getVault, wrapTrustedHandler(getVault, AppChannels.getVault));
		ipcMain.handle(AppChannels.setVault, wrapTrustedHandler((enabled: boolean) => setVault(enabled), AppChannels.setVault));

		ipcMain.handle(
			AppChannels.getAvailableUpdate,
			wrapSimpleHandler(() => availableUpdateVersion, AppChannels.getAvailableUpdate)
		);

		ipcMain.handle(
			AppChannels.installUpdate,
			wrapTrustedHandler(async () => {
				requireUnrestrictedNetwork();
				// ponytail: unsigned mac builds can't self-install; sign + notarize to drop this branch
				if (process.platform === 'darwin') {
					await shell.openExternal(
						`https://github.com/HaraldBregu/kucedr/releases/tag/v${availableUpdateVersion}`
					);
					return;
				}
				await autoUpdater.downloadUpdate();
				autoUpdater.quitAndInstall();
			}, AppChannels.installUpdate)
		);

		ipcMain.handle(
			AppChannels.openDataFolder,
			wrapTrustedHandler(async () => {
				await mkdir(userDataLocation(), { recursive: true });
				await openPathOrThrow(userDataLocation());
			}, AppChannels.openDataFolder)
		);

		ipcMain.handle(
			AppChannels.getActivity,
			wrapSimpleHandler(() => logger.getActivity(), AppChannels.getActivity)
		);

		ipcMain.handle(
			AppChannels.openProvidersFolder,
			wrapTrustedHandler(async () => {
				await openPathOrThrow(providersDir());
			}, AppChannels.openProvidersFolder)
		);

		ipcMain.handle(
			AppChannels.models,
			wrapSimpleHandler(() => {
				return [...loadModels()];
			}, AppChannels.models)
		);

		ipcMain.handle(
			AppChannels.vectorDatabases,
			wrapSimpleHandler(() => {
				return [...loadVectorDatabases()];
			}, AppChannels.vectorDatabases)
		);

		ipcMain.handle(
			AppChannels.storages,
			wrapSimpleHandler(() => {
				return [...loadStorages()];
			}, AppChannels.storages)
		);

		ipcMain.handle(
			AppChannels.mcps,
			wrapSimpleHandler(() => {
				return [...loadMcps()];
			}, AppChannels.mcps)
		);

		watchModels(() => eventBus.broadcast(AppChannels.modelsChanged));

		ipcMain.handle(
			AppChannels.openExternalUrl,
			wrapTrustedHandler(async (url: string) => {
				const target = externalUrl(url);
				if (!target) throw new Error('Invalid external URL.');
				await openExternal(target);
			}, AppChannels.openExternalUrl)
		);

		ipcMain.handle(
			AppChannels.unfurlUrl,
			wrapTrustedHandler((url: string) => {
				requireUnrestrictedNetwork();
				return unfurlUrl(url);
			}, AppChannels.unfurlUrl)
		);

		ipcMain.handle(
			AppChannels.setTrayEnabled,
			wrapTrustedHandler((enabled: boolean) => {
				setStoredTrayEnabled(enabled);
				eventBus.emit('tray:set-enabled', { enabled });
				eventBus.broadcast(AppChannels.trayEnabledChanged, enabled);
			}, AppChannels.setTrayEnabled)
		);

		ipcMain.handle(
			AppChannels.getTrayEnabled,
			wrapSimpleHandler(() => {
				return getStoredTrayEnabled();
			}, AppChannels.getTrayEnabled)
		);

		ipcMain.handle(
			AppChannels.getLaunchState,
			wrapSimpleHandler(() => {
				return getStoredLaunchState();
			}, AppChannels.getLaunchState)
		);

		ipcMain.handle(
			AppChannels.setKeepAwake,
			wrapTrustedHandler((enabled: boolean) => {
				applyKeepAwake(enabled);
				setStoredKeepAwake(enabled);
				eventBus.broadcast(AppChannels.keepAwakeChanged, enabled);
			}, AppChannels.setKeepAwake)
		);

		ipcMain.handle(
			AppChannels.getKeepAwake,
			wrapSimpleHandler(() => {
				return getStoredKeepAwake();
			}, AppChannels.getKeepAwake)
		);

		ipcMain.handle(AppChannels.getLock, wrapTrustedHandler(getLock, AppChannels.getLock));
		ipcMain.handle(AppChannels.setLock, wrapTrustedHandler(setLock, AppChannels.setLock));
		ipcMain.handle(AppChannels.remoteImage, wrapTrustedHandler(remoteImage, AppChannels.remoteImage));
		ipcMain.handle(AppChannels.getSites, wrapTrustedHandler(getSites, AppChannels.getSites));
		ipcMain.handle(AppChannels.setSites, wrapTrustedHandler(setSites, AppChannels.setSites));
		ipcMain.handle(AppChannels.getMask, wrapTrustedHandler(getMask, AppChannels.getMask));
		ipcMain.handle(AppChannels.setMask, wrapTrustedHandler(setMask, AppChannels.setMask));
		ipcMain.handle(AppChannels.getKeepLess, wrapTrustedHandler(getKeepLess, AppChannels.getKeepLess));
		ipcMain.handle(AppChannels.setKeepLess, wrapTrustedHandler(setKeepLess, AppChannels.setKeepLess));
		ipcMain.handle(
			AppChannels.getPriceOverride,
			wrapTrustedHandler(getPriceOverride, AppChannels.getPriceOverride)
		);
		ipcMain.handle(
			AppChannels.setPriceOverride,
			wrapTrustedHandler(setPriceOverride, AppChannels.setPriceOverride)
		);
		ipcMain.handle(AppChannels.getPresets, wrapTrustedHandler(listPresets, AppChannels.getPresets));
		ipcMain.handle(
			AppChannels.setPreset,
			wrapTrustedHandler((id: string, enabled: boolean) => {
				const presets = setPreset(id, enabled);
				emitThemeChangeEvent();
				return presets;
			}, AppChannels.setPreset)
		);
		ipcMain.handle(
			AppChannels.getPresetOptions,
			wrapTrustedHandler(listPresetOptions, AppChannels.getPresetOptions)
		);
		ipcMain.handle(AppChannels.savePreset, wrapTrustedHandler(savePreset, AppChannels.savePreset));
		ipcMain.handle(
			AppChannels.removePreset,
			wrapTrustedHandler(removePreset, AppChannels.removePreset)
		);
		ipcMain.handle(AppChannels.hidden, wrapTrustedHandler(hidden, AppChannels.hidden));
		ipcMain.handle(AppChannels.unlock, wrapTrustedHandler(unlock, AppChannels.unlock));
		ipcMain.handle(
			AppChannels.unlockWithTouchId,
			wrapTrustedHandler(unlockWithTouchId, AppChannels.unlockWithTouchId)
		);
		ipcMain.handle(AppChannels.resetLock, wrapTrustedHandler(resetLock, AppChannels.resetLock));
		ipcMain.handle(
			AppChannels.unlockWithHello,
			wrapTrustedHandler(unlockWithHello, AppChannels.unlockWithHello)
		);
		ipcMain.handle(
			AppChannels.refreshHello,
			wrapTrustedHandler(
				async () => {
					await checkHelloAvailability();
					return getLock();
				},
				AppChannels.refreshHello
			)
		);
		ipcMain.handle(AppChannels.lockNow, wrapTrustedHandler(lock, AppChannels.lockNow));

		ipcMain.handle(
			AppChannels.setSoundFeedbackEnabled,
			wrapTrustedHandler((enabled: boolean) => {
				setStoredSoundFeedbackEnabled(enabled);
				const menuItem = Menu.getApplicationMenu()?.getMenuItemById('sound-feedback');
				if (menuItem) menuItem.checked = enabled;
				eventBus.broadcast(AppChannels.soundFeedbackEnabledChanged, enabled);
			}, AppChannels.setSoundFeedbackEnabled)
		);

		ipcMain.handle(
			AppChannels.getSoundFeedbackEnabled,
			wrapSimpleHandler(() => {
				return getStoredSoundFeedbackEnabled();
			}, AppChannels.getSoundFeedbackEnabled)
		);

		ipcMain.handle(
			AppChannels.setNotificationsEnabled,
			wrapTrustedHandler((enabled: boolean) => {
				setStoredNotificationsEnabled(enabled);
			}, AppChannels.setNotificationsEnabled)
		);

		ipcMain.handle(
			AppChannels.notify,
			wrapTrustedHandler((body: string) => {
				if (!getStoredNotificationsEnabled() || !Notification.isSupported()) return;
				new Notification({ title: app.getName(), body: String(body).slice(0, 200) }).show();
			}, AppChannels.notify)
		);

		ipcMain.handle(
			AppChannels.getNotificationsEnabled,
			wrapSimpleHandler(() => {
				return getStoredNotificationsEnabled();
			}, AppChannels.getNotificationsEnabled)
		);

		ipcMain.handle(
			AppChannels.setAnonymousMode,
			wrapTrustedHandler(async (sessionId: string, enabled: boolean) => {
				if (!isUuid(sessionId) || typeof enabled !== 'boolean') throw new Error('Invalid anonymous mode setting.');
				setAnonymous(sessionId, currentWorkspace().sessions, enabled);
				if (enabled) await memoryFor(currentWorkspace()).remove(sessionId);
			}, AppChannels.setAnonymousMode)
		);

		ipcMain.handle(
			AppChannels.getAnonymousMode,
			wrapSimpleHandler((sessionId: string) => {
				return isUuid(sessionId) && isAnonymous(currentWorkspace().sessions, sessionId);
			}, AppChannels.getAnonymousMode)
		);

		ipcMain.handle(
			AppChannels.setUpdateChannel,
			wrapTrustedHandler((channel: UpdateChannel) => {
				setStoredUpdateChannel(channel);
				eventBus.emit('updates:changed', { channel });
			}, AppChannels.setUpdateChannel)
		);

		ipcMain.handle(
			AppChannels.getUpdateChannel,
			wrapSimpleHandler(() => {
				return getStoredUpdateChannel();
			}, AppChannels.getUpdateChannel)
		);

		ipcMain.handle(AppChannels.getUpdatesAsked, wrapSimpleHandler(getUpdatesAsked, AppChannels.getUpdatesAsked));

		ipcMain.handle(
			AppChannels.setChatTextSize,
			wrapTrustedHandler((size: ChatTextSize) => {
				setStoredChatTextSize(size);
				const menuItem = Menu.getApplicationMenu()?.getMenuItemById(`chat-text-size-${size}`);
				if (menuItem) menuItem.checked = true;
				eventBus.broadcast(AppChannels.chatTextSizeChanged, size);
			}, AppChannels.setChatTextSize)
		);

		ipcMain.handle(
			AppChannels.getChatTextSize,
			wrapSimpleHandler(() => getStoredChatTextSize(), AppChannels.getChatTextSize)
		);

		ipcMain.handle(
			AppChannels.setFont,
			wrapTrustedHandler((font: AppFont) => {
				setFont(font);
				const menuItem = Menu.getApplicationMenu()?.getMenuItemById(`font-${font}`);
				if (menuItem) menuItem.checked = true;
				eventBus.broadcast(AppChannels.fontChanged, font);
			}, AppChannels.setFont)
		);

		ipcMain.handle(AppChannels.getFont, wrapSimpleHandler(getFont, AppChannels.getFont));

		ipcMain.handle(
			AppChannels.setZoomFactor,
			wrapTrustedHandler((factor: ZoomFactor) => {
				setStoredZoomFactor(factor);
				eventBus.broadcast(AppChannels.zoomFactorChanged, factor);
			}, AppChannels.setZoomFactor)
		);

		ipcMain.handle(
			AppChannels.getZoomFactor,
			wrapSimpleHandler(() => getStoredZoomFactor(), AppChannels.getZoomFactor)
		);

		ipcMain.handle(AppChannels.getWorkspaceImageModel, wrapSimpleHandler(() => getWorkspaceImageModel(), AppChannels.getWorkspaceImageModel));
		ipcMain.handle(AppChannels.setWorkspaceImageModel, wrapTrustedHandler((model: { providerId: string; modelId: string }) => setWorkspaceImageModel(model), AppChannels.setWorkspaceImageModel));
		ipcMain.handle(AppChannels.getWorkspaceVoiceModel, wrapSimpleHandler(() => getWorkspaceVoiceModel(), AppChannels.getWorkspaceVoiceModel));
		ipcMain.handle(AppChannels.setWorkspaceVoiceModel, wrapTrustedHandler((model: { providerId: string; modelId: string }) => setWorkspaceVoiceModel(model), AppChannels.setWorkspaceVoiceModel));
		ipcMain.handle(AppChannels.getWorkspaceModelOptions, wrapSimpleHandler(() => getWorkspaceModelOptions(), AppChannels.getWorkspaceModelOptions));
		ipcMain.handle(AppChannels.setWorkspaceModelOption, wrapTrustedHandler((option: { key: string; name: string; value: string }) => setWorkspaceModelOption(option), AppChannels.setWorkspaceModelOption));
		ipcMain.handle(AppChannels.getWorkspaceModel, wrapSimpleHandler(() => getWorkspaceModel(), AppChannels.getWorkspaceModel));
		ipcMain.handle(AppChannels.setWorkspaceModel, wrapTrustedHandler((model: { providerId: string; modelId: string }) => setWorkspaceModel(model), AppChannels.setWorkspaceModel));

		ipcMain.handle(
			AppChannels.setWorkspaceWideContent,
			wrapTrustedHandler((enabled: boolean) => {
				setStoredWorkspaceWideContent(enabled);
			}, AppChannels.setWorkspaceWideContent)
		);

		ipcMain.handle(AppChannels.exportDocument, wrapTrustedHandler((name: string, format: 'md' | 'html' | 'pdf' | 'csv', content: string) => exportDocument(name, format, content), AppChannels.exportDocument));

		ipcMain.handle(
			AppChannels.getWorkspaceWideContent,
			wrapSimpleHandler(() => {
				return getStoredWorkspaceWideContent();
			}, AppChannels.getWorkspaceWideContent)
		);

		ipcMain.handle(
			AppChannels.setWorkspaceReader,
			wrapTrustedHandler((reader: WorkspaceReader) => {
				setStoredWorkspaceReader(reader);
			}, AppChannels.setWorkspaceReader)
		);

		ipcMain.handle(
			AppChannels.getWorkspaceReader,
			wrapSimpleHandler(() => {
				return getStoredWorkspaceReader();
			}, AppChannels.getWorkspaceReader)
		);

		ipcMain.handle(
			AppChannels.setLanguage,
			wrapTrustedHandler((language: AppLanguage) => {
				setStoredLanguage(language);
				eventBus.emit('language:changed', { language });
			}, AppChannels.setLanguage)
		);

		ipcMain.handle(
			AppChannels.getLanguage,
			wrapSimpleHandler(() => {
				return getStoredLanguage();
			}, AppChannels.getLanguage)
		);

		ipcMain.handle(
			AppChannels.setTheme,
			wrapTrustedHandler((theme: AppTheme) => {
				setStoredTheme(theme);
				nativeTheme.themeSource = theme;
				emitThemeChangeEvent();
			}, AppChannels.setTheme)
		);

		ipcMain.handle(
			AppChannels.getTheme,
			wrapSimpleHandler(() => {
				return getStoredTheme();
			}, AppChannels.getTheme)
		);

		ipcMain.handle(
			AppChannels.getThemeData,
			wrapSimpleHandler((): AppThemeData => {
				return getThemeData();
			}, AppChannels.getThemeData)
		);

		ipcMain.handle(
			AppChannels.getSandboxStatus,
			wrapSimpleHandler(() => sandbox.status(), AppChannels.getSandboxStatus)
		);

		ipcMain.handle(
			AppChannels.setupSandbox,
			wrapTrustedHandler(() => sandbox.setup(), AppChannels.setupSandbox)
		);

		ipcMain.handle(
			AppChannels.getMicrophoneInputId,
			wrapSimpleHandler(() => getStoredMicrophoneInputId(), AppChannels.getMicrophoneInputId)
		);

		ipcMain.handle(
			AppChannels.setMicrophoneInputId,
			wrapTrustedHandler((inputId: string) => {
				setStoredMicrophoneInputId(inputId);
			}, AppChannels.setMicrophoneInputId)
		);

		ipcMain.handle(
			AppChannels.getVoiceAgentAppearance,
			wrapSimpleHandler(() => getStoredVoiceAgentAppearance(), AppChannels.getVoiceAgentAppearance)
		);

		ipcMain.handle(
			AppChannels.setVoiceAgentAppearance,
			wrapTrustedHandler((appearance: VoiceAgentAppearance) => {
				setStoredVoiceAgentAppearance(appearance);
				eventBus.broadcast(AppChannels.voiceAgentAppearanceChanged, appearance);
			}, AppChannels.setVoiceAgentAppearance)
		);

		ipcMain.handle(
			AppChannels.getMicrophonePermission,
			wrapSimpleHandler(() => {
				return microphoneSettings();
			}, AppChannels.getMicrophonePermission)
		);

		ipcMain.handle(
			AppChannels.setMicrophoneEnabled,
			wrapSimpleHandler((_enabled: boolean) => {
				return microphoneSettings();
			}, AppChannels.setMicrophoneEnabled)
		);

		ipcMain.handle(
			AppChannels.requestMicrophonePermission,
			wrapTrustedHandler(async () => {
				if (process.platform === 'darwin') {
					await systemPreferences.askForMediaAccess('microphone');
				}
				return microphoneSettings();
			}, AppChannels.requestMicrophonePermission)
		);

		ipcMain.handle(
			AppChannels.openSystemPreference,
			wrapTrustedHandler(async (pane: SystemPreferencePaneId) => {
				const url = SYSTEM_PREFERENCE_PANES[pane];
				if (!url) {
					throw new Error(`Unknown system preference pane: ${pane}`);
				}
				await shell.openExternal(url);
			}, AppChannels.openSystemPreference)
		);

		ipcMain.handle(
			AppChannels.getCameraPermission,
			wrapSimpleHandler(() => {
				return cameraSettings();
			}, AppChannels.getCameraPermission)
		);

		ipcMain.handle(
			AppChannels.setCameraEnabled,
			wrapSimpleHandler((_enabled: boolean) => {
				return cameraSettings();
			}, AppChannels.setCameraEnabled)
		);

		ipcMain.handle(
			AppChannels.openVideo,
			wrapTrustedHandler(async (videoPath: string) => {
				await openPathOrThrow(validatedVideoPath(videoPath));
			}, AppChannels.openVideo)
		);

		ipcMain.handle(
			AppChannels.showImageContextMenu,
			wrapIpcHandler((event, imagePath: string) => {
				trusted.assert(event);
				showImageContextMenu(event, imagePath);
			}, AppChannels.showImageContextMenu)
		);

		ipcMain.handle(
			AppChannels.showVideoContextMenu,
			wrapIpcHandler((event, videoPath: string) => {
				trusted.assert(event);
				showVideoContextMenu(event, videoPath);
			}, AppChannels.showVideoContextMenu)
		);

		ipcMain.handle(
			AppChannels.showAudioContextMenu,
			wrapIpcHandler((event, audioPath: string) => {
				trusted.assert(event);
				showAudioContextMenu(event, audioPath);
			}, AppChannels.showAudioContextMenu)
		);

		ipcMain.handle(
			AppChannels.uploadProvider,
			wrapIpcHandler((event) => {
				trusted.assert(event);
				return uploadProvider(event, () => {
					refreshProviderCatalog();
					eventBus.broadcast(AppChannels.modelsChanged);
				});
			}, AppChannels.uploadProvider)
		);

		ipcMain.handle(
			AppChannels.requestCameraPermission,
			wrapTrustedHandler(async () => {
				if (process.platform === 'darwin') {
					await systemPreferences.askForMediaAccess('camera');
				}
				return cameraSettings();
			}, AppChannels.requestCameraPermission)
		);

		ipcMain.handle(
			AppChannels.getScreenCapturePermission,
			wrapSimpleHandler(() => {
				if (process.platform !== 'darwin') {
					return { systemStatus: 'unknown', requiresRelaunch: false };
				}
				try {
					const systemStatus = systemPreferences.getMediaAccessStatus('screen');
					return {
						systemStatus,
						requiresRelaunch: systemStatus === 'granted',
					};
				} catch {
					return { systemStatus: 'unknown', requiresRelaunch: false };
				}
			}, AppChannels.getScreenCapturePermission)
		);

		ipcMain.handle(
			AppChannels.requestScreenCapturePermission,
			wrapTrustedHandler(async () => {
				if (process.platform === 'darwin' && !app.isPackaged) {
					let status = systemPreferences.getMediaAccessStatus('screen');
					if (status !== 'granted') {
						await warmUpDevScreenCapture();
						status = systemPreferences.getMediaAccessStatus('screen');
					}
					return { systemStatus: status, requiresRelaunch: status === 'granted' };
				}
				if (process.platform !== 'darwin') {
					return { systemStatus: 'unknown', requiresRelaunch: false };
				}
				return {
					systemStatus: systemPreferences.getMediaAccessStatus('screen'),
					requiresRelaunch: false,
				};
			}, AppChannels.requestScreenCapturePermission)
		);

		logger.info('AppIpc', `Registered ${this.name} module`);
	}
}
