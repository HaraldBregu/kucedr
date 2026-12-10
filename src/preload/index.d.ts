export type * from '../shared/api_types';

import type {
	MemoryApi,
	AgentApi,
	CodingApi,
	AppApi,
	RecorderApi,
	TaskApi,
	McpApi,
	DriveApi,
	ModelsApi,
	ProviderApi,
	SearchApi,
	SkillsApi,
	PluginsApi,
	ScriptsApi,
	EventsApi,
	ServicesApi,
	LibraryApi,
	StorageApi,
	DatabaseApi,
	AppsApi,
	WindowApi,
	DataApi,
	TerminalApi,
	BrowserPaneApi,
	AuthApi,
	CloudApi,
	WorkspacesApi,
} from '../shared/api_types';

declare global {
	interface Window {
		memory: MemoryApi;
		bots: import('../shared/bot').BotsApi;
		win: WindowApi;
		app: AppApi;
		agent: AgentApi;
		coding: CodingApi;
		coder: CodingApi;
		recorder: RecorderApi;
		tasks: TaskApi;
		skills: SkillsApi;
		plugins: PluginsApi;
		scripts: ScriptsApi;
		events: EventsApi;
		services: ServicesApi;
		library: LibraryApi;
		mcp: McpApi;
		drive: DriveApi;
		models: ModelsApi;
		storage: StorageApi;
		database: DatabaseApi;
		provider: ProviderApi;
		search: SearchApi;
		apps: AppsApi;
		dataControls: DataApi;
		terminalAPI: TerminalApi;
		browserPane: BrowserPaneApi;
		auth: AuthApi;
		cloud: CloudApi;
		workspaces: WorkspacesApi;
	}
}
