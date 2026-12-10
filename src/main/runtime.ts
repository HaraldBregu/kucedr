import { app, BrowserWindow, crashReporter, dialog, nativeTheme, shell } from 'electron';
import { interruptRuns } from './runs';
import { mkdirSync } from 'node:fs';
import { Main } from './create_window';
import { Tray } from './tray';
import { setTrayEnabled } from './set_tray_enabled';
import {
	getTrayEnabled,
	setTrayEnabled as setStoredTrayEnabled,
	getKeepAwake,
	setKeepAwake as setStoredKeepAwake,
	getSoundFeedbackEnabled,
	setSoundFeedbackEnabled,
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
	getComputerUse,
	setComputerUse,
} from './settings_store';
import { stopDriver } from './computer/driver';
import { computerHolder } from './computer/lease';
import type { AppLanguage } from '../shared/app_types';
import { Menu } from './menu';
import { setKeepAwake } from './keep_awake';
import { startUpdater } from './updater';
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
import { startStorageSync, stopStorageSync, sweepUploads } from './backup';
import { startRagSchedule, stopRagSchedule } from './agent/knowledge/rag';
import { AppChannels, WorkspacesChannels } from '../shared/ipc_channels_definitions';
import { listPersonas } from './personas/list';
import { readPersona } from './personas/read';
import { setPersona } from './personas/set';
import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import { openWorkspace } from './workspaces/open';
import { normalizeAgentProfiles } from './agent/agent_profiles';
import { startRetention } from './retention/schedule';
import { openedWorkspaces } from './workspaces/opened';
import { listWorkspaces } from './workspaces/list';
import { resolveWorkspace } from './workspaces/resolve';
import { senderWorkspace } from './workspaces/sender';
import { switchWorkspace } from './workspaces/switch';
import { withinWorkspace } from './workspaces/within';
import { authLinks } from './cloud/links';
import { pluginLinkId, pluginLinks } from './plugins/plugins_link';
import { loadLocalEnvironment } from './cloud/environment';
import { VoiceWindow } from './voice_window';
import { findBrowserProfiles } from './agent/permissions/browsers';
import { paneEvents } from './agent/tools/web/browser/pane';
import { history } from './browser/history';
import { configurePrivacy } from './privacy/configure';
import { isPrivacyEnabled, privacyChanged } from './privacy/state';
import { rewriteTaskPrompts } from './tasks/tasks_rewrite';
import { checkHelloAvailability } from './lock/hello';
import { enableVaultOnFreshInstall } from './vault/fresh';
import { isVaultEnabled, registerVaultHook } from './vault/state';
import { saveTabs } from './browser/snapshot';
import { deleteAnonymousSessions } from './agent/session/session_delete_anonymous_sessions';
import { openAppWindows } from './apps/app_render';
import { watchIdle } from './lock/idle';
import { watchPasswordLock } from './browser/primary';
import { getLock, isLocked, lock, lockChanged } from './lock/state';
import { paneShown } from './agent/tools/web/browser/pane';
import { voiceBrowsing } from './agent/realtime_voice/browsing';
import type { LockState } from '../shared/lock';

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
const { eventBus, appState, windowFactory, logger, windowContextManager, agentService } = services;
const mainWindow = new Main(appState, windowFactory, windowContextManager);
const voiceWindow = new VoiceWindow(windowFactory, windowContextManager);
const startedEarly = !isPrivacyEnabled() && !isVaultEnabled();
if (startedEarly) {
	agentService.start(logger);
	startRagSchedule(logger);
}
privacyChanged.on('change', (state) => eventBus.broadcast(AppChannels.privacyChanged, state));
lockChanged.on('change', (state: LockState) => {
	eventBus.broadcast(AppChannels.lockChanged, state);
	if (!state.locked) return;
	voiceWindow.end();
	for (const tab of paneShown.values()) tab.view.setVisible(false);
	paneShown.clear();
	for (const { window } of openAppWindows.values()) {
		if (!window.isDestroyed()) window.hide();
	}
});
// Re-bind safety net with the real logger now that it exists.
setupProcessSafetyNet(logger);
setupMemoryMonitor(logger);
logger.info('CrashReporter', `Crash dumps path: ${app.getPath('crashDumps')}`);
logger.info('Main', 'Starting app');
logger.info('Main', 'Enabling IPC modules...');
registerIpcHandlers(services, eventBus, {
	openVoiceConversation: (chatSessionId) =>
		isLocked() ? mainWindow.showOrCreate() : voiceWindow.open(chatSessionId),
	openMain: () => mainWindow.openMain(),
	openStart: () => mainWindow.openStart(),
	openWorkspaceWindow: (workspaceId) => void mainWindow.createAdditionalWindow(workspaceId),
	onWorkspacesChanged: () => menuManager.create(),
});
setupAppLifecycle(appState, logger);
setupEventLogging(logger);

const shortcutManager = new ShortcutManager();

app.on('browser-window-created', (_event, win) => {
	shortcutManager.attach(win);
});

const trayManager = new Tray({
	onToggleChat: () => mainWindow.toggleVisibility(),
	onStartPersona: () => (isLocked() ? mainWindow.showOrCreate() : voiceWindow.start()),
	onHidePersona: () => voiceWindow.hide(),
	onShowPersona: () => (isLocked() ? mainWindow.showOrCreate() : voiceWindow.show()),
	onQuit: () => {
		appState.setQuitting();
		app.quit();
	},
	isAppVisible: () => mainWindow.isVisible(),
	isPersonaActive: () => voiceWindow.isActive(),
	isPersonaVisible: () => voiceWindow.isVisible(),
	getMicrophoneInputs: async () => {
		const win = mainWindow.getWindow();
		if (!win || win.isDestroyed()) return [];
		try {
			return await win.webContents.executeJavaScript(
				`(async () => {
					if (!navigator.mediaDevices?.enumerateDevices) return [];
					const devices = await navigator.mediaDevices.enumerateDevices();
					return devices
						.filter((device) => device.kind === 'audioinput' && device.deviceId !== 'default' && device.deviceId !== 'communications')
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
		trayManager.updateContextMenu();
	},
	isComputerUseEnabled: () => getComputerUse(),
	onComputerUseChange: (enabled) => {
		setComputerUse(enabled);
		if (!getComputerUse()) stopDriver();
	},
	isComputerHeld: () => computerHolder() !== undefined,
	onStopComputerUse: () => {
		const holder = computerHolder();
		stopDriver();
		if (holder) agentService.cancel(holder.runId);
	},
});

voiceWindow.setOnVisibilityChange(() => {
	trayManager.updateContextMenu();
});

const menuManager = new Menu({
	onLanguageChange: (lng) => {
		setStoredLanguage(lng as AppLanguage);
		trayManager.updateLanguage(lng);
		BrowserWindow.getAllWindows().forEach((win) => {
			win.webContents.send('change-language', lng);
		});
	},
	onNewWindow: () => {
		logger.info('Menu', 'Creating new launcher window');
		mainWindow.createAdditionalWindow();
	},
	getWorkspaces: listWorkspaces,
	getWindowWorkspace: () => {
		const win = mainWindow.getFocusedAppWindow();
		return win ? senderWorkspace(win.webContents)?.id : undefined;
	},
	onWorkspaceSelect: (id) => {
		const win = mainWindow.getFocusedAppWindow();
		if (win) switchWorkspace(win.webContents, id);
		eventBus.emit('theme:changed', {});
		menuManager.create();
	},
	getPersonas: (workspaceId) =>
		listPersonas(workspaceId).personas.flatMap((persona) =>
			persona.manifest
				? [{ name: persona.name, title: persona.manifest.title, active: persona.active, ready: persona.missing.length === 0 }]
				: []
		),
	onPersonaSelect: (workspaceId, name) => {
		try {
			setPersona(workspaceId, name, name === null ? undefined : readPersona(name).hash);
		} catch (error) {
			logger.warn('Menu', 'Could not change the persona', error);
		}
		eventBus.broadcast(AppChannels.modelsChanged);
		eventBus.broadcast(WorkspacesChannels.changed);
		eventBus.emit('theme:changed', {});
		menuManager.create();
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
	},
});
lockChanged.on('change', () => menuManager.create());
app.on('browser-window-focus', () => menuManager.create());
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
	if (!startedEarly) {
		await configurePrivacy();
		agentService.start(logger);
		startRagSchedule(logger);
	}
	watchIdle();
	watchPasswordLock();
	void findBrowserProfiles().catch((error) => logger.error('Permissions', 'Browser profile scan failed', error));
	recordAppLaunch();
	if (app.isPackaged) startUpdater(eventBus, logger);
	void sweepUploads().catch((error) => logger.error('Storage', 'Upload leftovers could not be removed', error));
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
	app.once('before-quit', unsubscribeAuthLinks);
	void authInitialization.then(() => authLinks.flush());
	const unsubscribePluginLinks = pluginLinks.subscribe(async (url) => {
		const id = pluginLinkId(new URL(url));
		if (id) mainWindow.showRoute(`settings/plugins/marketplace/${id}`);
	});
	app.once('before-quit', unsubscribePluginLinks);
	void pluginLinks.flush();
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
	app.once('before-quit', () => {
		void stopWatchingApps();
	});
	// Apply persisted settings on startup (updateLanguage builds the menu)
	const storedLanguage = getLanguage();
	menuManager.updateLanguage(storedLanguage);
	setTrayEnabled(trayManager, getTrayEnabled());
	trayManager.updateLanguage(storedLanguage);
	nativeTheme.themeSource = getTheme();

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
	});

	openWorkspace(resolveWorkspace(DEFAULT_WORKSPACE));
	startRetention(agentService, logger);
	paneEvents.on('change', () => saveTabs());
	app.once('before-quit', () => {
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
}).catch((error: unknown) => {
	dialog.showErrorBox('Kucedr could not start', error instanceof Error ? error.message : String(error));
	app.exit(1);
});

// Core window and quit-state handlers are managed by setupAppLifecycle.

app.on('will-quit', () => {
	setKeepAwake(false);
	services.terminalManager.shutdown();
});

let shutdownPromise: Promise<void> | undefined;
let shutdownComplete = false;
app.on('before-quit', (event) => {
	if (shutdownComplete) return;
	event.preventDefault();
	if (shutdownPromise) return;
	shutdownPromise = Promise.resolve().then(async () => {
		interruptRuns();
		destroyAllApps();
		stopStorageSync();
		stopRagSchedule();
		await cleanup(services);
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
