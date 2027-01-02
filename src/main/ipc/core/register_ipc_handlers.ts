import { MemoryIpc } from '../memory';
import { BotsIpc } from '../bots';
import { AgentIpc } from '../agent';
import { AppIpc } from '../app';
import { RecorderIpc } from '../recorder';
import { TaskIpc } from '../tasks';
import { McpIpc } from '../mcp';
import { DriveIpc } from '../drive';
import { ModelsIpc } from '../models';
import { SkillsIpc } from '../skills';
import { PluginsIpc } from '../plugins';
import { ScriptsIpc } from '../scripts';
import { EventsIpc } from '../events';
import { ServicesIpc } from '../services';
import { LibraryIpc } from '../library';
import { ProviderStoreIpc } from '../provider';
import { SearchIpc } from '../search';
import { StorageIpc } from '../storage';
import { DatabaseIpc } from '../database';
import { AppsIpc } from '../apps';
import { WindowIpc } from '../window';
import { DataIpc } from '../data';
import { RealtimeVoiceIpc } from '../realtime_voice';
import { CoderIpc } from '../coder';
import { TerminalIpc } from '../terminal';
import { BrowserIpc } from '../browser';
import { DetachedBrowser } from '../../browser_window';
import { MessagingIpc } from '../messaging';
import { ChannelsIpc } from '../channels';
import { AuthIpc } from '../auth';
import { CloudIpc } from '../cloud';
import { WorkspacesIpc } from '../workspaces';
import type { EventBus } from '../../event_bus';
import type { MainServices } from '../../bootstrap';
import { memoryFor } from '../../memory/for';
import { currentWorkspace } from '../../workspaces/current';

export function registerIpcHandlers(
	services: MainServices,
	eventBus: EventBus,
	options: {
		openMain?: () => void;
		showRoute?: (route: string, workspaceId?: string) => void;
		openStart?: () => void;
		openBots?: () => void;
		openChannels?: () => void;
		openWorkspaceWindow?: (workspaceId: string) => void;
		onWorkspacesChanged?: () => void;
	} = {}
): void {
	const {
		logger,
		agentService,
		botHarness,
		chats,
		codingService,
		codingSessions,
		realtimeVoiceManager,
		windowFactory,
		appRegistry,
		appStorage,
		storageOperations,
		terminalManager,
		windowContextManager,
		authService,
		cloudService,
		cloudClient,
	} = services;

	const safeRegister = (name: string, register: () => void): void => {
		try {
			register();
		} catch (error) {
			logger.error('Bootstrap', `Failed to register IPC module: ${name}`, error);
		}
	};

	safeRegister('app', () =>
		new AppIpc().register(
			{
				logger,
				appRegistry,
				appStorage,
				sandbox: agentService.sandbox,
				windows: windowContextManager,
			},
			eventBus
		)
	);
	safeRegister('auth', () =>
		new AuthIpc().register(
			{ auth: authService, client: cloudClient, windows: windowContextManager, apps: appRegistry },
			eventBus
		)
	);
	safeRegister('workspaces', () =>
		new WorkspacesIpc().register(
			{
				chats,
				bots: botHarness,
				terminals: terminalManager,
				windows: windowContextManager,
				apps: appRegistry,
				openWindow: options.openWorkspaceWindow,
				onChanged: options.onWorkspacesChanged,
			},
			eventBus
		)
	);
	safeRegister('cloud', () =>
		new CloudIpc().register(
			{ cloud: cloudService, windows: windowContextManager, apps: appRegistry },
			eventBus
		)
	);
	safeRegister('agent', () =>
		new AgentIpc().register(
			{
				logger,
				agent: agentService,
				bots: botHarness,
				chats,
				windows: windowContextManager,
				apps: appRegistry,
				showRoute: options.showRoute,
			},
			eventBus
		)
	);
	safeRegister('memory', () =>
		new MemoryIpc().register({
			windows: windowContextManager,
			apps: appRegistry,
			memory: () => memoryFor(currentWorkspace()),
		})
	);
	safeRegister('bots', () =>
		new BotsIpc().register({ windows: windowContextManager, apps: appRegistry, bots: botHarness })
	);
	safeRegister('coder', () =>
		new CoderIpc().register(
			{ coding: codingService, sessions: codingSessions, appRegistry, windows: windowContextManager, showRoute: options.showRoute },
			eventBus
		)
	);
	safeRegister('recorder', () =>
		new RecorderIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('tasks', () =>
		new TaskIpc().register(
			{ windows: windowContextManager, apps: appRegistry, agent: agentService },
			eventBus
		)
	);
	safeRegister('mcp', () =>
		new McpIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('drive', () =>
		new DriveIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('models', () =>
		new ModelsIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('realtime-voice', () =>
		new RealtimeVoiceIpc().register(
			{
				voice: realtimeVoiceManager,
				windows: windowContextManager,
				apps: appRegistry,
			},
			eventBus
		)
	);
	safeRegister('skills', () =>
		new SkillsIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('plugins', () =>
		new PluginsIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('scripts', () =>
		new ScriptsIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('events', () =>
		new EventsIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('services', () => new ServicesIpc().register());
	safeRegister('library', () =>
		new LibraryIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('provider-store', () =>
		new ProviderStoreIpc().register(
			{
				windows: windowContextManager,
				apps: appRegistry,
				logger,
			},
			eventBus
		)
	);
	safeRegister('search', () =>
		new SearchIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('storage', () =>
		new StorageIpc().register(
			{ appRegistry, storageOperations, windows: windowContextManager },
			eventBus
		)
	);
	safeRegister('database', () =>
		new DatabaseIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('apps', () =>
		new AppsIpc().register(
			{ windowFactory, appRegistry, windows: windowContextManager, appStorage },
			eventBus
		)
	);
	safeRegister('data', () =>
		new DataIpc().register(
			{
				chats,
				windows: windowContextManager,
				apps: appRegistry,
			},
			eventBus
		)
	);
	safeRegister('window', () =>
		new WindowIpc().register(
			{
				logger,
				appRegistry,
				openMain: options.openMain,
				showRoute: options.showRoute,
				openStart: options.openStart,
				openBots: options.openBots,
				openChannels: options.openChannels,
			},
			eventBus
		)
	);
	safeRegister('terminal', () =>
		new TerminalIpc().register(
			{
				logger,
				manager: terminalManager,
				windows: windowContextManager,
				apps: appRegistry,
			},
			eventBus
		)
	);
	safeRegister('browser', () =>
		new BrowserIpc().register(
			{
				windows: windowContextManager,
				apps: appRegistry,
				detached: new DetachedBrowser(services.appState, windowFactory, windowContextManager),
			},
			eventBus
		)
	);
	safeRegister('messaging', () =>
		new MessagingIpc().register({ windows: windowContextManager, apps: appRegistry }, eventBus)
	);
	safeRegister('channels', () =>
		new ChannelsIpc().register({ windows: windowContextManager, apps: appRegistry, agent: agentService, bots: botHarness }, eventBus)
	);

	logger.info('Bootstrap', 'Registered IPC modules');
}
