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
import { botStore } from './bots/store';
import { leaveBots } from './bots/leave';
import type { WorkEvent } from '../shared/event_types';
import { existsSync } from 'node:fs';
import { infoFile } from './agent/session/session_info_file';
import { readWorkspaces } from './workspaces/read';
import { resolveWorkspace } from './workspaces/resolve';
import { withinWorkspace } from './workspaces/within';
import { EnvironmentManager } from './terminal/environment';
import { app } from 'electron';
import path from 'node:path';
import { AgentsDaemon } from './daemon/client';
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

export interface MainServices {
	appState: AppState;
	eventBus: EventBus;
	logger: LoggerService;
	agentService: Agent;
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
	const codingService = new Coding({
		store: codingStore,
		projects: new CodingProjectStore(),
		environment: () => environment.get(process.env.SHELL || '/bin/zsh'),
	});
	const codingSessions = new CodingSessions(codingService);
	void codingService.checkSignIns();
	const agentService = new Agent(new ExecSandbox(), memoryFor, codingSessions);
	const wake = (sessionId: string, workspaceId: string, report: string): Promise<unknown> => {
		const run = Promise.resolve().then(() => {
			const target = readWorkspaces().some((entry) => entry.id === workspaceId)
				? workspaceId
				: DEFAULT_WORKSPACE;
			if (!existsSync(infoFile(resolveWorkspace(target).sessions, sessionId))) return;
			const sent = withinWorkspace(target, () =>
				agentService.send('', 'main', {
					type: 'default',
					sessionId,
					internal: report,
					streamEvent: (event) => eventBus.broadcastToWindows(AgentChannels.response, event),
				})
			);
			eventBus.broadcastToWindows(AgentChannels.runStarted, { sessionId, workspaceId: target });
			return sent;
		});
		return run.catch((error: unknown) =>
			logger.error('Agent', 'Could not report finished background work', error)
		);
	};
	codingSessions.onSettled = wake;
	agentService.onBotSettled = wake;
	agentService.onBotRun = (sessionId, workspaceId) => {
		eventBus.broadcastToWindows(AgentChannels.runStarted, { sessionId, workspaceId });
		return (event) => eventBus.broadcastToWindows(AgentChannels.response, event);
	};
	eventListeners.add((event) => eventBus.emit('work:event', event));
	const busy = (chatId: string, workspaceId: string): boolean =>
		withinWorkspace(workspaceId, () => agentService.getSessionSnapshot(chatId).activeRun !== undefined);
	eventBus.on('work:event', ({ payload }) => {
		reportRun(payload as WorkEvent, busy, wake);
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
	setAccountToken(() => authService.getAccessToken());
	authService.onStateChanged(() => eventBus.broadcastToWindows(AppChannels.modelsChanged));
	// A crash can leave a bot marked as working.
	botStore().set('bots', botStore().get('bots').map(({ status: _stale, ...bot }) => bot));
	const stopMessaging = cloudClient ? startMessaging(cloudClient, authService, (message) => agentService.remoteBotMessage(message)) : undefined;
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
		botLaunch((session, program) => agentService.terminal(session, program)),
		// ponytail: Windows keeps bot chats' programs in main, they end with the app.
		process.platform === 'win32' ? undefined : new AgentsDaemon(path.join(userDataLocation(), 'agents'), path.resolve(app.getAppPath(), 'out/main/agents.js')),
		botAdopt((session, program) => agentService.terminal(session, program))
	);
	void terminalManager.adopt();
	// Work handed to a terminal bot runs in a bot chat's program started here, with no window.
	agentService.terminals = {
		open: (session, program, cwd) => terminalManager.create(undefined, { id: session, session, program, cwd, cols: 120, rows: 32 }).then(() => undefined),
		close: (session) => void terminalManager.close(session),
		watched: (session) => terminalManager.watched(session),
	};
	const cloudService = new CloudService(
		authService,
		cloudClient ? new SupabaseCloudRepository(cloudClient) : undefined
	);
	eventBus.on('window:closed', (event) => {
		agentService.cancelWindow((event.payload as { windowId: number }).windowId);
		codingService.cancelWindow((event.payload as { windowId: number }).windowId);
		void realtimeVoiceManager.stopWindow((event.payload as { windowId: number }).windowId);
	});

	logger.info('Bootstrap', 'Registered global services');

	return {
		appState,
		eventBus,
		logger,
		agentService,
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
		codingService,
		storageOperations,
	} = services;
	logger.info('Bootstrap', 'Starting cleanup');
	const recorderCleanup = Promise.all([microphone.destroy(), camera.destroy(), screen.destroy()]);
	// The bots' terminal work ends as stopped, not failed by the close of its programs.
	agentService.stopTerminals();
	leaveBots();
	terminalManager.shutdown();
	await Promise.all([...memories.values()].map((memory) => memory.stop()));
	eventListeners.clear();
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
