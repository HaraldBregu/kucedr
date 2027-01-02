import { listThemes } from '../plugins/themes';
import { DARK_THEME_COLORS, LIGHT_THEME_COLORS } from '../../shared/theme';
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
	ScreenCapturePermissionSettings,
	SystemPreferencePaneId,
	AppLanguage,
	AppTheme,
	AppThemeData,
	AppThemeColors,
	UpdateChannel,
	WorkspaceReader,
	ChatTextSize,
	AppFont,
	ZoomFactor,
} from '../../shared/app_types';
import { workspaceFileType } from '../../shared/workspace';
import { wrapIpcHandler, wrapSimpleHandler } from './core/error_handler';
import { FOLLOWING_WINDOWS, type FollowingWindow } from '../../shared/follows';
import { setKeepAwake as applyKeepAwake } from '../keep_awake';
import { exportDocument } from '../export';
import { autoUpdater, availableUpdateVersion } from '../updater';
import {
	getTrayEnabled as getStoredTrayEnabled,
	setTrayEnabled as setStoredTrayEnabled,
	getKeepAwake as getStoredKeepAwake,
	setKeepAwake as setStoredKeepAwake,
	getFollows,
	getSoundFeedbackEnabled as getStoredSoundFeedbackEnabled,
	setSoundFeedbackEnabled as setStoredSoundFeedbackEnabled,
	getNotificationsEnabled as getStoredNotificationsEnabled,
	setNotificationsEnabled as setStoredNotificationsEnabled,
	getChatFullWidth as getStoredChatFullWidth,
	setChatFullWidth as setStoredChatFullWidth,
	getChatOutline as getStoredChatOutline,
	setChatOutline as setStoredChatOutline,
	getKeepLess,
	setKeepLess,
	getPriceOverride,
	setPriceOverride,
	getUpdateChannel as getStoredUpdateChannel,
	setUpdateChannel as setStoredUpdateChannel,
	getChatTextSize as getStoredChatTextSize,
	setChatTextSize as setStoredChatTextSize,
	getFont,
	setFont,
	getIconStroke,
	setIconStroke,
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
	getLaunchState as getStoredLaunchState,
} from '../settings_store';
import { getWorkspaceImageModel, setWorkspaceImageModel, getWorkspaceModel, setWorkspaceModel, getWorkspaceVoiceModel, setWorkspaceVoiceModel, getWorkspaceModelOptions, setWorkspaceModelOption } from '../editor/store';
import { AgentChannels, AppChannels } from '../../shared/ipc_channels_definitions';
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
import { askForNotifications } from '../notifications/ask';
import { askForLocalNetwork } from '../network';
import { getVault, setVault } from '../vault/state';
import { getLock, lock, setLock, unlock } from '../lock/state';
import { getSites, setSites } from '../agent/sandbox/sites';
import { hidden } from '../mask/hidden';
import { leaks } from '../shield/leaks';
import { getMask, setMask } from '../mask/settings';
import { remoteImage } from '../remote_image';
import { checkHelloAvailability, unlockWithHello } from '../lock/hello';
import { unlockWithTouchId } from '../lock/touch';
import { resetLock } from '../lock/reset';
import { TrustedRenderer } from './core/trusted';
import { phrase } from '../phrase';

export interface AppIpcDeps {
	logger: LoggerService;
	appRegistry: AppRegistry;
	appStorage: AppStorage;
	sandbox: ExecSandbox;
	windows: WindowContextManager;
}

const SYSTEM_PREFERENCE_PANES: Partial<
	Record<NodeJS.Platform, Partial<Record<SystemPreferencePaneId, string>>>
> = {
	darwin: {
		ScreenCapture: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
		Camera: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera',
		Microphone: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
		Notifications: 'x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=com.kucedr.kucedr',
		FilesAndFolders: 'x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders',
		LocalNetwork: 'x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork',
	},
	win32: {
		Camera: 'ms-settings:privacy-webcam',
		Microphone: 'ms-settings:privacy-microphone',
	},
};

async function askForScreenCapture(): Promise<void> {
	await Promise.race([
		desktopCapturer
			.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } })
			.catch(() => undefined),
		new Promise<void>((resolve) => setTimeout(resolve, 1500)),
	]);
}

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
			...(isDark ? DARK_THEME_COLORS : LIGHT_THEME_COLORS),
			...contrast,
			...(selected ? (isDark ? selected.dark : selected.light) : {}),
			'sidebar-translucency-opacity': getSidebarTranslucency() ? '0.2' : '1',
		},
	};
}

function getMicrophoneSystemStatus(): MicrophoneSystemPermissionStatus {
	if (process.platform === 'linux') return 'unknown';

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
	if (process.platform === 'linux') return 'unknown';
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

function screenCaptureSettings(): ScreenCapturePermissionSettings {
	return {
		systemStatus:
			process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'unknown',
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
		throw new Error(phrase('providerFolder'));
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
	try {
		await copyFile(imagePath, result.filePath);
	} catch (error) {
		dialog.showErrorBox(app.getName(), error instanceof Error ? error.message : String(error));
	}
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
	const image = nativeImage.createFromPath(imagePath);
	const menu = Menu.buildFromTemplate([
		{ label: phrase('open'), click: () => void shell.openPath(imagePath) },
		{ label: phrase('openLocation'), click: () => shell.showItemInFolder(imagePath) },
		{ type: 'separator' },
		{
			label: phrase('copyImage'),
			enabled: !image.isEmpty(),
			click: () =>
				void clipboard.write([
					new ClipboardItem({
						'image/png': new Blob([new Uint8Array(image.toPNG())], {
							type: 'image/png',
						}),
					}),
				]),
		},
		{ label: phrase('copyPath'), click: () => clipboard.writeText(imagePath) },
		{ type: 'separator' },
		{ label: phrase('saveAs'), click: () => void saveImageAs(imagePath, window) },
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
		{ label: phrase('open'), click: () => void shell.openPath(audioPath) },
		{ label: phrase('openLocation'), click: () => shell.showItemInFolder(audioPath) },
		{ type: 'separator' },
		{ label: phrase('copyPath'), click: () => clipboard.writeText(audioPath) },
		{ type: 'separator' },
		{ label: phrase('saveAs'), click: () => void saveImageAs(audioPath, window) },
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
		{ label: phrase('open'), click: () => void shell.openPath(videoPath) },
		{ label: phrase('openLocation'), click: () => shell.showItemInFolder(videoPath) },
		{ type: 'separator' },
		{ label: phrase('copyPath'), click: () => clipboard.writeText(videoPath) },
		{ type: 'separator' },
		{ label: phrase('saveAs'), click: () => void saveImageAs(videoPath, window) },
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
		eventBus.on('theme:changed', emitThemeChangeEvent);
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
				) throw new Error(phrase('themeUnavailable'));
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
				// ponytail: unsigned mac and Windows builds can't self-install; sign them to drop this branch
				if (process.platform !== 'linux') {
					await shell.openExternal(
						`${__APP_HOMEPAGE__}/releases/tag/v${availableUpdateVersion}`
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
			wrapTrustedHandler(() => logger.getActivity(), AppChannels.getActivity)
		);

		ipcMain.handle(
			AppChannels.openProvidersFolder,
			wrapTrustedHandler(async () => {
				await openPathOrThrow(providersDir());
			}, AppChannels.openProvidersFolder)
		);

		ipcMain.handle(
			AppChannels.models,
			wrapTrustedHandler(() => {
				return [...loadModels()];
			}, AppChannels.models)
		);

		ipcMain.handle(
			AppChannels.vectorDatabases,
			wrapTrustedHandler(() => {
				return [...loadVectorDatabases()];
			}, AppChannels.vectorDatabases)
		);

		ipcMain.handle(
			AppChannels.storages,
			wrapTrustedHandler(() => {
				return [...loadStorages()];
			}, AppChannels.storages)
		);

		ipcMain.handle(
			AppChannels.mcps,
			wrapTrustedHandler(() => {
				return [...loadMcps()];
			}, AppChannels.mcps)
		);

		watchModels(() => eventBus.broadcast(AppChannels.modelsChanged));

		ipcMain.handle(
			AppChannels.openExternalUrl,
			wrapTrustedHandler(async (url: string) => {
				const target = externalUrl(url);
				if (!target) throw new Error('Invalid external URL.');
				if (leaks(target)) throw new Error('The address carries a stored key.');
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
				const menuItem = Menu.getApplicationMenu()?.getMenuItemById('menu-bar');
				if (menuItem) menuItem.checked = enabled;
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
				const menuItem = Menu.getApplicationMenu()?.getMenuItemById('keep-awake');
				if (menuItem) menuItem.checked = enabled;
				eventBus.broadcast(AppChannels.keepAwakeChanged, enabled);
			}, AppChannels.setKeepAwake)
		);

		ipcMain.handle(
			AppChannels.getKeepAwake,
			wrapSimpleHandler(() => {
				return getStoredKeepAwake();
			}, AppChannels.getKeepAwake)
		);

		ipcMain.handle(
			AppChannels.setFollows,
			wrapTrustedHandler((window: FollowingWindow, enabled: boolean) => {
				if (FOLLOWING_WINDOWS.includes(window) && typeof enabled === 'boolean') eventBus.emit('window:follows', { window, enabled });
			}, AppChannels.setFollows)
		);

		ipcMain.handle(
			AppChannels.getFollows,
			wrapSimpleHandler((window: FollowingWindow) => FOLLOWING_WINDOWS.includes(window) && getFollows(window), AppChannels.getFollows)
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
				if (enabled && process.platform === 'darwin') askForNotifications();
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
			AppChannels.setChatFullWidth,
			wrapTrustedHandler((enabled: boolean) => {
				setStoredChatFullWidth(enabled);
				const menuItem = Menu.getApplicationMenu()?.getMenuItemById('chat-full-width');
				if (menuItem) menuItem.checked = enabled;
				eventBus.broadcast(AppChannels.chatFullWidthChanged, enabled);
			}, AppChannels.setChatFullWidth)
		);

		ipcMain.handle(
			AppChannels.getChatFullWidth,
			wrapSimpleHandler(() => {
				return getStoredChatFullWidth();
			}, AppChannels.getChatFullWidth)
		);

		ipcMain.handle(
			AppChannels.setChatOutline,
			wrapTrustedHandler((enabled: boolean) => {
				setStoredChatOutline(enabled);
				eventBus.broadcast(AppChannels.chatOutlineChanged, enabled);
			}, AppChannels.setChatOutline)
		);

		ipcMain.handle(
			AppChannels.getChatOutline,
			wrapSimpleHandler(() => {
				return getStoredChatOutline();
			}, AppChannels.getChatOutline)
		);

		ipcMain.handle(
			AppChannels.setAnonymousMode,
			wrapTrustedHandler(async (sessionId: string, enabled: boolean) => {
				if (!isUuid(sessionId) || typeof enabled !== 'boolean') throw new Error('Invalid anonymous mode setting.');
				setAnonymous(sessionId, currentWorkspace().sessions, enabled);
				// What may answer in the chat changes with it, so the windows read that again.
				eventBus.broadcastToWindows(AgentChannels.sessionsChanged);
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
			AppChannels.setIconStroke,
			wrapTrustedHandler((stroke: number) => {
				setIconStroke(stroke);
				eventBus.broadcast(AppChannels.iconStrokeChanged, stroke);
			}, AppChannels.setIconStroke)
		);

		ipcMain.handle(AppChannels.getIconStroke, wrapSimpleHandler(getIconStroke, AppChannels.getIconStroke));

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
				const menuItem = Menu.getApplicationMenu()?.getMenuItemById(`theme-${theme}`);
				if (menuItem) menuItem.checked = true;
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
				eventBus.emit('microphone:changed', { inputId });
			}, AppChannels.setMicrophoneInputId)
		);

		ipcMain.handle(
			AppChannels.getMicrophonePermission,
			wrapSimpleHandler(() => {
				return microphoneSettings();
			}, AppChannels.getMicrophonePermission)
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
				const url = SYSTEM_PREFERENCE_PANES[process.platform]?.[pane];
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
				return screenCaptureSettings();
			}, AppChannels.getScreenCapturePermission)
		);

		ipcMain.handle(
			AppChannels.requestScreenCapturePermission,
			wrapTrustedHandler(async () => {
				if (process.platform === 'darwin' && screenCaptureSettings().systemStatus !== 'granted') {
					await askForScreenCapture();
				}
				return screenCaptureSettings();
			}, AppChannels.requestScreenCapturePermission)
		);

		ipcMain.handle(
			AppChannels.requestNotificationPermission,
			wrapTrustedHandler(askForNotifications, AppChannels.requestNotificationPermission)
		);

		ipcMain.handle(
			AppChannels.requestLocalNetworkPermission,
			wrapTrustedHandler(askForLocalNetwork, AppChannels.requestLocalNetworkPermission)
		);

		logger.info('AppIpc', `Registered ${this.name} module`);
	}
}
