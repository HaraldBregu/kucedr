import { app, crashReporter, dialog, ipcMain, Menu as ElectronMenu, nativeTheme, shell } from 'electron';
import { interruptRuns, removeOutputs } from './runs';
import { guardQuit } from './bots/guard';
import { quitHold } from './quit/held';
import { quitWork, whenQuitting } from './quit/when';
import { mkdirSync } from 'node:fs';
import { Main } from './create_window';
import { Tray } from './tray';
import { setTrayEnabled } from './set_tray_enabled';
import {
	getTrayEnabled,
	setTrayEnabled as setStoredTrayEnabled,
	getKeepAwake,
	setKeepAwake as setStoredKeepAwake,
	getFollows,
	setFollows,
	getSoundFeedbackEnabled,
	setSoundFeedbackEnabled,
	getChatFullWidth,
	setChatFullWidth,
	getChatTextSize,
	setChatTextSize,
	getFont,
	setFont,
	getZoomFactor,
	setZoomFactor,
	getLanguage,
	setLanguage as setStoredLanguage,
	getTheme,
	setTheme as setStoredTheme,
	getMicrophoneInputId,
	setMicrophoneInputId,
	recordAppLaunch,
} from './settings_store';
import type { AppLanguage } from '../shared/app_types';
import { Menu } from './menu';
import { setKeepAwake } from './keep_awake';
import { startUpdater } from './updater';
import { resumeSchedules } from './shared/resume';
import { userDataLocation } from './shared/user_data_location';
import { destroyAllApps, ensureApps, watchApps } from './apps/app_index';
import { ShortcutManager } from './shortcuts';
import { setupAppLifecycle } from './lifecycle';
import {
	registerLocalResourceProtocolHandler,
	registerLocalResourceProtocolScheme,
	setupMediaPermissionHandlers,
} from './protocol';
import { registerIpcHandlers } from './ipc/core/register_ipc_handlers';
import { setupEventLogging, setupProcessSafetyNet } from './shared/error_reporter';
import { setupMemoryMonitor } from './shared/metrics';
import { bootstrapServices, cleanup } from './bootstrap';
import { keepLegacyRoots, startStorageSync, stopStorageSync, sweepUploads } from './backup';
import { startRagSchedule, stopRagSchedule } from './agent/knowledge/rag';
import { AppChannels } from '../shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE, DEFAULT_WORKSPACE_NAME } from '../shared/workspaces_types';
import { openWorkspace } from './workspaces/open';
import { normalizeAgentProfiles } from './agent/agent_profiles';
import { startRetention } from './retention/schedule';
import { openedWorkspaces } from './workspaces/opened';
import { readWorkspaces } from './workspaces/read';
import { resolveWorkspace } from './workspaces/resolve';
import { senderWorkspace } from './workspaces/sender';
import { sweepPartitions } from './workspaces/sweep';
import { switchWorkspace } from './workspaces/switch';
import { withinWorkspace } from './workspaces/within';
import { authLinks, creditLinks } from './cloud/links';
import { pluginLinkId, pluginLinks } from './plugins/plugins_link';
import { loadLocalEnvironment } from './cloud/environment';
import { BotsWindow } from './bots_window';
import { ChannelsWindow } from './channels_window';
import type { Follows } from '../shared/follows';
import { TerminalWindow } from './terminal_window';
import { findBrowserProfiles } from './agent/permissions/browsers';
import { paneEvents, paneTabs, paneWindows } from './agent/tools/web/browser/pane';
import { history } from './browser/history';
import { configurePrivacy } from './privacy/configure';
import { privacyChanged } from './privacy/state';
import { unfinishedTasks } from './tasks';
import { rewriteTaskPrompts } from './tasks/tasks_rewrite';
import { checkHelloAvailability } from './lock/hello';
import { enableVaultOnFreshInstall } from './vault/fresh';
import { registerVaultHook } from './vault/state';
import { saveTabs } from './browser/snapshot';
import { deleteAnonymousSessions } from './agent/session/session_delete_anonymous_sessions';
import { openAppWindows } from './apps/app_render';
import { watchIdle } from './lock/idle';
import { watchPasswordLock } from './browser/primary';
import { getLock, isLocked, lock, lockChanged } from './lock/state';
import { paneShown } from './agent/tools/web/browser/pane';
import { voiceBrowsing } from './agent/realtime_voice/browsing';
import type { LockState } from '../shared/lock';
import { phrase } from './phrase';

// // DIAG: bump V8 old-space heap to confirm whether crashes (Chromium OOM,
// // exception 0xE0000008) come from the V8/JS heap or from native/C++
// // allocations. Must run before V8 isolates fully initialize. If crashes
// // take noticeably longer with this set, the leak is JS-side.
// app.commandLine.appendSwitch('js-flags', '--max-old-space-size=8192');
// if (process.platform === 'linux') {
// 	app.commandLine.appendSwitch('enable-transparent-visuals');
// }

loadLocalEnvironment(app.getAppPath(), app.isPackaged);
registerLocalResourceProtocolScheme();

// Install process-level safety net BEFORE anything else so we can see silent exits.
setupProcessSafetyNet();

// Start Chromium crash capture as early as possible so renderer/process
// crashes produce dumps instead of only a generic Crashpad stderr line.
try {
	const crashDumpsPath = app.getPath('crashDumps');
	console.log(`[CrashReporter] crash dumps path: ${crashDumpsPath}`);
	crashReporter.start({
		submitURL: '',
		uploadToServer: false,
	});
} catch (error) {
	console.error('[CrashReporter] Failed to start', error);
}

// Bootstrap new architecture - FULL INTEGRATION ENABLED
const services = bootstrapServices();
const { eventBus, appState, windowFactory, logger, windowContextManager, agentService, botHarness, chats, codingSessions, realtimeVoiceManager } = services;
const mainWindow = new Main(appState, windowFactory, windowContextManager);
const botsWindow = new BotsWindow(
	appState,
	windowFactory,
	windowContextManager,
	(win) => win.webContents.isCurrentlyAudible() || chats.runsIn(win.id) || services.terminalManager.shells(win.webContents.id)
);
const openBots = (): void => (isLocked() ? mainWindow.showOrCreate() : botsWindow.show());
const channelsWindow = new ChannelsWindow(appState, windowFactory, windowContextManager);
const terminalWindow = new TerminalWindow(appState, windowFactory, windowContextManager);
const openTerminal = (): void => (isLocked() ? mainWindow.showOrCreate() : terminalWindow.show());
const openChannels = (): void => (isLocked() ? mainWindow.showOrCreate() : channelsWindow.show());
removeOutputs();
privacyChanged.on('change', (state) => eventBus.broadcast(AppChannels.privacyChanged, state));
let wasLocked = isLocked();
lockChanged.on('change', (state: LockState) => {
	const unlocking = wasLocked && !state.locked;
	wasLocked = state.locked;
	eventBus.broadcast(AppChannels.lockChanged, state);
	for (const { popup } of paneTabs.values()) {
		if (state.locked) popup?.hide();
		else popup?.showInactive();
	}
	for (const { window, ready } of openAppWindows.values()) {
		if (window.isDestroyed()) continue;
		if (state.locked) window.hide();
		else if (unlocking && ready) window.showInactive();
	}
	if (!state.locked) return;
	botsWindow.hide();
	for (const tab of paneShown.values()) tab.view.setVisible(false);
	paneShown.clear();
	for (const { view } of paneTabs.values()) view.webContents.closeDevTools();
});
// Re-bind safety net with the real logger now that it exists.
setupProcessSafetyNet(logger);
setupMemoryMonitor(logger);
logger.info('CrashReporter', `Crash dumps path: ${app.getPath('crashDumps')}`);
logger.info('Main', 'Starting app');
logger.info('Main', 'Enabling IPC modules...');
registerIpcHandlers(services, eventBus, {
	openMain: () => {
		mainWindow.openMain();
		eventBus.emit('main:opened', {});
	},
	showRoute: (route, workspaceId) => (isLocked() ? mainWindow.showOrCreate() : mainWindow.showRoute(route, workspaceId)),
	openStart: () => mainWindow.openStart(),
	openBots,
	openChannels,
	openWorkspaceWindow: (workspaceId) => void mainWindow.createAdditionalWindow(workspaceId),
	onWorkspacesChanged: () => menuManager.create(),
});
setupAppLifecycle(appState, logger);
guardQuit(
	appState,
	botHarness,
	{
		unfinished: () => agentService.unfinishedChatRuns + unfinishedTasks() + codingSessions.unfinishedSessions,
		busy: () => agentService.busy || unfinishedTasks() > 0 || codingSessions.busy,
	},
	realtimeVoiceManager,
	() => mainWindow.getWindow()
);
setupEventLogging(logger);

const shortcutManager = new ShortcutManager();

app.on('browser-window-created', (_event, win) => {
	shortcutManager.attach(win);
});

const trayManager = new Tray({
	onToggleChat: () => mainWindow.toggleVisibility(),
	onOpenBots: () => openBots(),
	onOpenTerminal: openTerminal,
	getFollows,
	onFollowsChange: (follows) => eventBus.emit('window:follows', follows),
	onOpenSettings: () => (isLocked() ? mainWindow.showOrCreate() : mainWindow.showRoute('settings/general')),
	onQuit: () => {
		appState.setQuitting();
		app.quit();
	},
	getMicrophoneInputs: async () => {
		const win = mainWindow.getWindow();
		if (!win || win.isDestroyed()) return [];
		try {
			return await win.webContents.executeJavaScript(
				`(async () => {
					if (!navigator.mediaDevices?.enumerateDevices) return [];
					const devices = await navigator.mediaDevices.enumerateDevices();
					return devices
						.filter((device) => device.kind === 'audioinput' && device.deviceId && device.deviceId !== 'default' && device.deviceId !== 'communications')
						.map((device, index) => ({ id: device.deviceId, label: device.label || 'Microphone ' + (index + 1) }));
				})()`,
				true
			);
		} catch {
			return [];
		}
	},
	getMicrophoneInputId: () => getMicrophoneInputId(),
	onMicrophoneInputChange: (inputId) => {
		setMicrophoneInputId(inputId);
		eventBus.emit('microphone:changed', { inputId });
	},
});

const menuManager = new Menu({
	getMicrophoneMenu: (language) => trayManager.microphoneMenu(language),
	onLanguageChange: (lng) => {
		setStoredLanguage(lng as AppLanguage);
		trayManager.updateLanguage(lng);
		eventBus.broadcast(AppChannels.languageChanged, lng as AppLanguage);
	},
	onNewWindow: () => {
		logger.info('Menu', 'Creating new launcher window');
		mainWindow.createAdditionalWindow();
	},
	getWorkspaces: () => [{ id: DEFAULT_WORKSPACE, name: DEFAULT_WORKSPACE_NAME }, ...readWorkspaces()],
	getWindowWorkspace: () => {
		const win = mainWindow.getFocusedAppWindow();
		return win ? senderWorkspace(win.webContents)?.id : undefined;
	},
	onWorkspaceSelect: (id) => {
		const win = mainWindow.getFocusedAppWindow();
		if (win) switchWorkspace(win.webContents, id);
		menuManager.create();
	},
	onBrowse: (id) => {
		const browser = [...paneWindows.values()].find((win) => win.isFocused());
		if (browser) return browser.webContents.send(AppChannels.shortcut, id);
		if (!mainWindow.getFocusedAppWindow()) mainWindow.showOrCreate();
		mainWindow.getFocusedAppWindow()?.webContents.send(AppChannels.shortcut, id);
	},
	getLockEnabled: () => getLock().enabled,
	onLockNow: lock,
	onShowShortcutGuide: () => mainWindow.showRoute('settings/shortcuts'),
	onOpenAppDataFolder: () => {
		void shell.openPath(app.getPath('userData'));
	},
	onOpenDataFolder: () => {
		mkdirSync(userDataLocation(), { recursive: true });
		void shell.openPath(userDataLocation());
	},
	getTrayEnabled,
	onTrayEnabledChange: (enabled) => {
		setStoredTrayEnabled(enabled);
		setTrayEnabled(trayManager, enabled);
		eventBus.broadcast(AppChannels.trayEnabledChanged, enabled);
	},
	getFollows,
	onFollowsChange: (follows) => eventBus.emit('window:follows', follows),
	getKeepAwake,
	onKeepAwakeChange: (enabled) => {
		setKeepAwake(enabled);
		setStoredKeepAwake(enabled);
		eventBus.broadcast(AppChannels.keepAwakeChanged, enabled);
	},
	getSoundFeedbackEnabled,
	onSoundFeedbackEnabledChange: (enabled) => {
		setSoundFeedbackEnabled(enabled);
		eventBus.broadcast(AppChannels.soundFeedbackEnabledChanged, enabled);
	},
	getFont,
	onFontChange: (font) => {
		setFont(font);
		eventBus.broadcast(AppChannels.fontChanged, font);
	},
	getChatFullWidth,
	onChatFullWidthChange: (enabled) => {
		setChatFullWidth(enabled);
		eventBus.broadcast(AppChannels.chatFullWidthChanged, enabled);
	},
	getChatTextSize,
	onChatTextSizeChange: (size) => {
		setChatTextSize(size);
		eventBus.broadcast(AppChannels.chatTextSizeChanged, size);
	},
	getZoomFactor,
	onZoomFactorChange: (factor) => {
		setZoomFactor(factor);
		eventBus.broadcast(AppChannels.zoomFactorChanged, factor);
	},
	getTheme,
	onThemeChange: (theme) => {
		setStoredTheme(theme);
		nativeTheme.themeSource = theme;
		eventBus.emit('theme:changed', {});
	},
});
ipcMain.on(AppChannels.refreshMicrophones, async (event) => {
	if (event.sender !== mainWindow.getWindow()?.webContents) return;
	await trayManager.refreshMicrophoneInputs();
	menuManager.create();
});
eventBus.on('microphone:changed', () => {
	menuManager.create();
	trayManager.updateContextMenu();
	eventBus.broadcast(AppChannels.microphoneInputChanged, getMicrophoneInputId());
});
lockChanged.on('change', () => menuManager.create());
app.on('browser-window-focus', () => menuManager.create());
if (process.platform === 'linux') app.on('browser-window-blur', () => trayManager.updateContextMenu());
voiceBrowsing.on('use', () => {
	if (!isLocked() && !mainWindow.isVisible()) mainWindow.showOrCreate();
});

// The tasks store keeps its prompts sealed or unsealed with the vault; the hook must be
// registered before any vault change, including the fresh-install one below.
registerVaultHook(rewriteTaskPrompts);

app.whenReady().then(async () => {
	try {
		normalizeAgentProfiles();
	} catch (error) {
		logger.error('Agent', 'Agent profiles could not be normalized', error);
	}
	try {
		enableVaultOnFreshInstall();
	} catch (error) {
		logger.error('Vault', 'Encryption could not be turned on', error);
	}
	deleteAnonymousSessions(resolveWorkspace(DEFAULT_WORKSPACE));
	// Caches whether Windows Hello is configured so the lock screens can offer it.
	if (process.platform === 'win32')
		void checkHelloAvailability().then(() => lockChanged.emit('change', getLock()));
	await configurePrivacy();
	botHarness.start();
	agentService.start(logger);
	startRagSchedule(logger);
	resumeSchedules();
	watchIdle();
	watchPasswordLock();
	void findBrowserProfiles().catch((error) => logger.error('Permissions', 'Browser profile scan failed', error));
	recordAppLaunch();
	if (app.isPackaged) startUpdater(eventBus, logger);
	if (app.isPackaged) void sweepUploads().catch((error) => logger.error('Storage', 'Upload leftovers could not be removed', error));
	void sweepPartitions().catch((error) =>
		logger.error('Workspaces', 'Browser data of removed workspaces could not be deleted', error)
	);
	keepLegacyRoots();
	startStorageSync(logger, services.storageOperations);
	services.cloudService.initialize();
	const authInitialization = services.authService.initialize();
	const unsubscribeAuthLinks = authLinks.subscribe(async (url) => {
		try {
			await services.authService.handleDeepLink(url);
		} catch (error) {
			logger.warn('Auth', 'Authentication callback failed', error);
		} finally {
			mainWindow.showOrCreate();
		}
	});
	whenQuitting(unsubscribeAuthLinks);
	void authInitialization.then(() => authLinks.flush());
	const unsubscribePluginLinks = pluginLinks.subscribe(async (url) => {
		const id = pluginLinkId(new URL(url));
		if (id) mainWindow.showRoute(`settings/plugins/marketplace/${id}`);
	});
	whenQuitting(unsubscribePluginLinks);
	void pluginLinks.flush();
	const unsubscribeCreditLinks = creditLinks.subscribe(async () => mainWindow.showRoute('settings/account'));
	whenQuitting(unsubscribeCreditLinks);
	void creditLinks.flush();
	setKeepAwake(getKeepAwake());
	registerLocalResourceProtocolHandler(logger);
	setupMediaPermissionHandlers(services.appRegistry);
	ensureApps();
	const stopWatchingApps = watchApps(
		() => {
			menuManager.create();
		},
		(error) => logger.error('Apps', 'App watcher failed', error)
	);
	whenQuitting(() => {
		void stopWatchingApps();
	});
	// Apply persisted settings on startup (updateLanguage builds the menu)
	const storedLanguage = getLanguage();
	menuManager.updateLanguage(storedLanguage);
	setTrayEnabled(trayManager, getTrayEnabled());
	trayManager.updateLanguage(storedLanguage);
	nativeTheme.themeSource = getTheme();

	// Asked for in Settings, the window itself, the native menu or the tray, which all show it.
	eventBus.on('window:follows', (event) => {
		const { window, enabled } = event.payload as Follows;
		if (enabled === getFollows(window)) return;
		setFollows(window, enabled);
		const item = ElectronMenu.getApplicationMenu()?.getMenuItemById(`${window}-follows`);
		if (item) item.checked = enabled;
		trayManager.updateContextMenu();
		eventBus.broadcast(AppChannels.followsChanged, { window, enabled });
		// After the answer to the window that asked, which may be the one made anew.
		setImmediate(() => (window === 'bots' ? botsWindow : terminalWindow).renew());
	});

	// Toggle tray from renderer settings
	eventBus.on('tray:set-enabled', (event) => {
		const { enabled } = event.payload as { enabled: boolean };
		setTrayEnabled(trayManager, enabled);
	});

	// Sync native menu + tray when language changes from renderer settings
	eventBus.on('language:changed', (event) => {
		const { language } = event.payload as { language: AppLanguage };
		menuManager.updateLanguage(language);
		trayManager.updateLanguage(language);
		eventBus.broadcast(AppChannels.languageChanged, language);
	});

	openWorkspace(resolveWorkspace(DEFAULT_WORKSPACE));
	startRetention(chats, logger);
	paneEvents.on('change', () => saveTabs());
	whenQuitting(() => {
		saveTabs(true);
		for (const id of openedWorkspaces) withinWorkspace(id, () => history(undefined, true));
	});

	// Create main window
	if (!mainWindow.getWindow()) mainWindow.create();

	// Update tray menu when window visibility changes
	mainWindow.setOnWindowVisibilityChange(() => {
		trayManager.updateContextMenu();
	});

	app.on('activate', () => {
		if (!mainWindow.isVisible()) mainWindow.showOrCreate();
	});
	app.on('second-instance', () => {
		if (!mainWindow.isVisible()) mainWindow.showOrCreate();
	});
}).catch((error: unknown) => {
	dialog.showErrorBox(phrase('notStarted'), error instanceof Error ? error.message : String(error));
	app.exit(1);
});

// Core window and quit-state handlers are managed by setupAppLifecycle.

app.on('will-quit', () => {
	if (quitHold.reopen) app.relaunch();
	setKeepAwake(false);
	services.terminalManager.shutdown();
});

let shutdownPromise: Promise<void> | undefined;
let shutdownComplete = false;
app.on('before-quit', (event) => {
	if (quitHold.held || shutdownComplete) return;
	event.preventDefault();
	if (shutdownPromise) return;
	shutdownPromise = Promise.resolve().then(async () => {
		await destroyAllApps();
		interruptRuns();
		stopStorageSync();
		stopRagSchedule();
		await cleanup(services).finally(() => Promise.allSettled(quitWork));
	});
	void shutdownPromise
		.catch((error) => {
			console.error('[Shutdown] Cleanup failed', error);
		})
		.finally(() => {
			shutdownComplete = true;
			app.quit();
		});
});
