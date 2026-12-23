import { memories } from './memory/all';
import { mcpPool } from './agent/tools/mcp/pool';
import { memoryFor } from './memory/for';
import { AppState } from './app_state';
import { EventBus } from './event_bus';
import { WindowContextManager } from './window_context';
import { WindowFactory } from './window_factory';
import { LoggerService } from './shared';
import { AppRegistry, AppStorage } from './apps/app_index';

import { Agent } from './agent/agent';
import { BotHarness } from './bots/harness';
import { EveryChat } from './chats';
import { ExecSandbox } from './agent/sandbox';
import { createRealtimeVoiceManager, type RealtimeVoiceManager } from './agent/realtime_voice';
import { StorageOperations, forkSync, stopSync } from './backup';
import { readBackupFailure, writeBackupFailure } from './backup/failure';
import { holdRestoredCode } from './backup/hold';
import { withStorageLock } from './storage';
import { preventStorageSuspension } from './storage/storage_suspension';
import { AgentChannels, AppChannels, StorageChannels } from '../shared/ipc_channels_definitions';
import type { StoragePullResult, StoragePushResult } from '../shared/storage_types';
import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import { Coding, CodingProjectStore, CodingStore } from './coding';
import { CodingSessions } from './coding/background';
import { eventListeners, reportRun, reportTask } from './events';
import { startMessaging } from './messaging/wire';
import { unmarkBots } from './bots/unmark';
import type { WorkEvent } from '../shared/event_types';
import { app } from 'electron';
import { existsSync } from 'node:fs';
import { infoFile } from './agent/session/session_info_file';
import { channelCase } from './channels/case';
import { readWorkspaces } from './workspaces/read';
import { resolveWorkspace } from './workspaces/resolve';
import { withinWorkspace } from './workspaces/within';
import { EnvironmentManager } from './terminal/environment';
import { setMcpShellPath } from './mcp/mcp_path';
import path from 'node:path';
import { AgentsDaemon } from './daemon/client';
import { runners } from './tasks/tasks_hook_state';
import { userDataLocation } from './shared/user_data_location';
import { botAdopt } from './terminal/adopt';
import { botLaunch } from './terminal/bot';
import { PtyManager } from './terminal/manager';
import { ShellDetector } from './terminal/shell';
import { AuthService } from './cloud/service';
import { setAccountToken } from './cloud/token';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CloudService } from './cloud/data';
import { loadCloudConfig } from './cloud/config';
import { AuthSessionStorage } from './cloud/session';
import { SupabaseAccountProvider } from './cloud/supabase/auth';
import { createSupabaseClient } from './cloud/supabase/client';
import { SupabaseCloudRepository } from './cloud/supabase/records';
import { camera, microphone, screen } from './recorder';
import { workerPath } from './shared/worker_path';

export interface MainServices {
	appState: AppState;
	eventBus: EventBus;
	logger: LoggerService;
	agentService: Agent;
	botHarness: BotHarness;
	chats: EveryChat;
	codingService: Coding;
	codingSessions: CodingSessions;
	realtimeVoiceManager: RealtimeVoiceManager;
	windowFactory: WindowFactory;
	windowContextManager: WindowContextManager;
	appRegistry: AppRegistry;
	appStorage: AppStorage;
	storageOperations: StorageOperations;
	terminalManager: PtyManager;
	authService: AuthService;
	cloudService: CloudService;
	cloudClient?: SupabaseClient;
	stopMessaging?: () => void;
}

export interface BootstrapResult extends MainServices {}

export function bootstrapServices(): BootstrapResult {
	const appState = new AppState();
	const eventBus = new EventBus();
	const logger = new LoggerService(eventBus);
	const appRegistry = new AppRegistry();
	const appStorage = new AppStorage();
	const windowFactory = new WindowFactory(logger, appRegistry);
	const codingStore = new CodingStore();
	const environment = new EnvironmentManager(logger);
	setMcpShellPath(async () => (await environment.get(process.env.SHELL || '/bin/zsh')).PATH);
	// ponytail: on Windows the bots' programs and turns run in the app and end with it; what they had open goes on at the next start.
	const agentsFolder = path.join(userDataLocation(), 'agents');
	const daemon = process.platform === 'win32' ? undefined : new AgentsDaemon(agentsFolder, 'agents-2', workerPath('agents'));
	const codingService = new Coding({
		store: codingStore,
		projects: new CodingProjectStore(),
		environment: () => environment.get(process.env.SHELL || '/bin/zsh'),
		// An AppImage's own files, which a turn loads as it goes, are gone once the app closes.
		...(process.env.APPIMAGE ? {} : { daemon }),
	});
	const codingSessions = new CodingSessions(codingService);
	void codingService.checkSignIns();
	const agentService = new Agent(new ExecSandbox(), memoryFor, codingSessions);
	const botHarness = new BotHarness(agentService, memoryFor, codingSessions);
	agentService.staff = botHarness;
	const chats = new EveryChat(agentService, botHarness);
	const wake = (sessionId: string, workspaceId: string, report?: string): Promise<unknown> => {
		const run = Promise.resolve().then(() => {
			const target = readWorkspaces().some((entry) => entry.id === workspaceId)
				? workspaceId
				: DEFAULT_WORKSPACE;
			if (!existsSync(infoFile(resolveWorkspace(target).sessions, sessionId))) return;
			const chat = channelCase(sessionId, target);
			const sent = withinWorkspace(target, () =>
				chats.wake(chat, report, (event) => eventBus.broadcastToWindows(AgentChannels.response, event))
			);
			eventBus.broadcastToWindows(AgentChannels.runStarted, { sessionId: chat, workspaceId: target });
			return sent;
		});
		return run.catch((error: unknown) =>
			logger.error('Agent', 'Could not report finished background work', error)
		);
	};
	codingSessions.onSettled = wake;
	botHarness.onSettled = wake;
	botHarness.onStarted = (sessionId, workspaceId) => {
		eventBus.broadcastToWindows(AgentChannels.runStarted, { sessionId, workspaceId });
		return (event) => eventBus.broadcastToWindows(AgentChannels.response, event);
	};
	eventListeners.add((event) => eventBus.emit('work:event', event));
	const busy = (chatId: string, workspaceId: string): boolean =>
		withinWorkspace(workspaceId, () => chats.of(chatId).getSessionSnapshot(chatId).activeRun !== undefined);
	eventBus.on('work:event', ({ payload }) => {
		reportRun(payload as WorkEvent, busy, wake, (...told) => botHarness.commandEnded(...told));
		reportTask(payload as WorkEvent, busy, wake);
	});
	const windowContextManager = new WindowContextManager(logger, eventBus);
	const realtimeVoiceManager = createRealtimeVoiceManager(agentService, eventBus);
	const cloudConfig = loadCloudConfig();
	const authStorage = cloudConfig ? new AuthSessionStorage() : undefined;
	const cloudClient =
		cloudConfig && authStorage ? createSupabaseClient(cloudConfig, authStorage) : undefined;
	const accountProvider =
		cloudClient && cloudConfig && authStorage
			? new SupabaseAccountProvider(cloudClient, cloudConfig, authStorage)
			: undefined;
	const authService = new AuthService(accountProvider ?? null);
	setAccountToken(() => authService.getAccessToken(), authService.restored);
	authService.onStateChanged(() => eventBus.broadcastToWindows(AppChannels.modelsChanged));
	// A crash can leave a bot marked as working.
	unmarkBots();
	const stopMessaging = cloudClient ? startMessaging(cloudClient, authService, (message) => botHarness.remoteMessage(message)) : undefined;
	const storageOperations = new StorageOperations(
		(status) => {
			eventBus.broadcastToWindows(StorageChannels.operationStatusChanged, status);
		},
		{
			backup: () => forkSync<StoragePushResult>('backup'),
			restore: () => holdRestoredCode(() => forkSync<StoragePullResult>('restore')),
			stop: stopSync,
			lock: withStorageLock,
			preventSuspension: preventStorageSuspension,
			lastFailure: { read: readBackupFailure, write: writeBackupFailure },
		}
	);
	const terminalManager = new PtyManager(
		logger,
		new ShellDetector(),
		environment,
		undefined,
		botLaunch((session, program) => botHarness.terminals.chat(session, program)),
		daemon,
		botAdopt((session, program) => botHarness.terminals.chat(session, program, true)),
		// Up to 1.3.0 the daemon had no version in its name.
		daemon && new AgentsDaemon(agentsFolder, 'agents')
	);
	terminalManager.printed = (session, data) => botHarness.terminals.printed(session, data);
	terminalManager.typed = (session, data) => botHarness.terminals.typed(session, data);
	terminalManager.left = (session) => botHarness.terminals.left(session);
	// Work handed to a terminal bot runs in a bot chat's program started here, with no window.
	botHarness.terminals.programs = {
		open: (session, program, cwd) => terminalManager.create(undefined, { id: session, session, program, cwd, cols: 120, rows: 32 }).then(() => undefined),
		close: (session) => void terminalManager.close(session),
		watched: (session, viewerId) => terminalManager.watched(session, viewerId),
		type: (session, data, paste) => terminalManager.type(session, data, paste),
		screen: (session) => terminalManager.screen(session),
		// The chats are read with the vault's key, which the app has once it is ready.
		adopt: (locked) => terminalManager.adopt(app.whenReady(), locked),
		ready: async () => daemon?.ready((id, body, at) => runners.get(id)?.(body, at) ?? 404),
	};
	const cloudService = new CloudService(
		authService,
		cloudClient ? new SupabaseCloudRepository(cloudClient) : undefined
	);
	eventBus.on('window:closed', (event) => {
		chats.cancelWindow((event.payload as { windowId: number }).windowId);
		codingService.cancelWindow((event.payload as { windowId: number }).windowId);
		void realtimeVoiceManager.stopWindow((event.payload as { windowId: number }).windowId);
	});

	logger.info('Bootstrap', 'Registered global services');

	return {
		appState,
		eventBus,
		logger,
		agentService,
		botHarness,
		chats,
		codingService,
		codingSessions,
		realtimeVoiceManager,
		windowFactory,
		windowContextManager,
		appRegistry,
		appStorage,
		storageOperations,
		terminalManager,
		authService,
		cloudService,
		cloudClient,
		stopMessaging,
	};
}

export async function cleanup(services: MainServices): Promise<void> {
	const {
		logger,
		windowContextManager,
		realtimeVoiceManager,
		terminalManager,
		cloudService,
		authService,
		agentService,
		botHarness,
		codingService,
		storageOperations,
	} = services;
	logger.info('Bootstrap', 'Starting cleanup');
	const recorderCleanup = Promise.all([microphone.destroy(), camera.destroy(), screen.destroy()]);
	// What the bots have open is kept for the next start, before anything here ends it.
	botHarness.leave();
	terminalManager.shutdown();
	await Promise.all([...memories.values()].map((memory) => memory.stop()));
	eventListeners.clear();
	botHarness.cancelAll();
	agentService.destroy();
	mcpPool.closeAll();
	codingService.destroy();
	await realtimeVoiceManager.stopAll();
	await windowContextManager.destroyAll();
	await storageOperations.settle();
	await recorderCleanup;
	services.stopMessaging?.();
	await cloudService.destroy();
	authService.destroy();
	logger.info('Bootstrap', 'Cleanup complete');
	logger.destroy();
}
