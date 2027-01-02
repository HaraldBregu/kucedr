import type {
	CatalogService,
	CatalogStorage,
	CatalogWebSearch,
	EnabledPluginProviders,
	PluginProviderKind,
	ProviderCredentialKind,
	ProviderCredentialSaveInput,
	PublicProvider,
	SavedProvider,
	CustomModelsInput,
} from './provider_types';
import type { SearchEngineId, SearchEngineInput, SearchSettings } from './search_types';
import type {
	StorageOperationStatus,
	StorageProvider,
	StorageProviderInput,
	StorageSyncFolder,
	StorageSyncSettings,
} from './storage_types';
import type { DatabaseConfiguration, VectorDatabaseService } from './database_types';
import type {
	McpData,
	McpLocalImportResult,
	McpOAuthStart,
	McpRegistry,
	McpServerInfo,
	McpSettings,
	McpStdioData,
	McpTestResult,
} from './mcp_types';
import type { DriveCreateInput, DriveFile, DriveSyncResult, DriveUpdateInput } from './drive_types';
import type { App } from './installed_app_types';
import type {
	AvailablePlugin,
	PluginInfo,
	PluginInstallProgress,
	PluginScriptInfo,
	PluginTraffic,
} from './plugin_types';
import type {
	TaskReport,
	TaskRuntime,
	TaskProposal,
	TaskSchedule,
	TaskScheduleCreateRequest,
	TaskScheduledTask,
	TaskScheduleUpdateRequest,
	TaskStatus,
} from '../main/tasks/tasks_types';
import type { ScriptRun } from './run_types';
import type { BoardEntry } from './event_types';
import type { RagIndexResult, RagMatch } from '../main/agent/knowledge/rag';
import type { RagConfiguration } from './rag_types';
import type { RagStatus } from './rag_status';
import type {
	PermissionsSchema,
	PermissionsView,
} from '../main/agent/permissions/permissions_types';
import type {
	AgentHistoryMessage,
	AgentCompactSessionResult,
	AgentPromptInputCapabilities,
	AgentRunOptions,
	AgentResponseEvent,
	AgentSessionSummary,
	ChatCategories,
	AgentRunInsights,
	AgentSessionSearchResult,
	AgentSessionSnapshot,
	AgentToolPermissionDecision,
	AgentToolPermissionScope,
	AgentUserInputAnswer,
	AgentUserInputScope,
	WorkspaceChangeEvent,
	WorkspaceTreeEntry,
	ModelReasoningEffort,
} from './agent_types';
import type {
	AgentToolConfiguration,
	AgentToolProfile,
	AgentToolProfileId,
	AgentToolReference,
} from './agent_tools';
import type { CatalogModel, ProviderModel } from './model_types';
import type { EmbeddingRequest, EmbeddingResult } from './embedding_types';
import type { ImageRequest, ImageResult } from './image_types';
import type { SoundFile, SoundRequest, SoundResult } from './sound_types';
import type {
	Recording,
	RecorderCaptureChunk,
	RecorderCaptureResult,
	RecorderCommand,
} from './recorder_types';
import type { VideoRequest, VideoResult } from './video_types';
import type { TextRequest } from './text_types';
import type { SpeechSynthesisRequest, SpeechSynthesisResult } from './speech_types';
import type {
	RealtimeVoiceEvent,
	RealtimeVoiceSession,
	RealtimeVoiceSetup,
	RealtimeVoiceSetupRequest,
	RealtimeVoiceStartRequest,
} from './realtime_voice';
import type {
	SttRealtimeEvent,
	SttRealtimeSession,
	SttRealtimeStartRequest,
	SttTranscriptionRequest,
	SttTranscriptionResult,
	SttModelSelection,
	SttSelectionMode,
} from './stt_transcription';
import type {
	SkillDeleteResult,
	SkillDownloadResult,
	SkillImportResult,
	SkillInfo,
	SkillSourceInfo,
	SkillLoadResult,
} from './skills_types';
import type {
	MicrophonePermissionSettings,
	CameraPermissionSettings,
	ScreenCapturePermissionSettings,
	SystemPreferencePaneId,
	AppLanguage,
	AppLaunchState,
	AppThemeData,
	AppTheme,
} from './app_types';
import type { ContextMenuDescriptor, AppNavigationBarOptions } from './window_types';
import type { WorkspaceAsset } from './workspace';
import type { AppStorageApi, AppStoreValue } from './app_store_types';
import type { SandboxStatus } from './sandbox';
import type {
	ChatHarness,
	ChatModel,
	CoderHarness,
	CodingAuthEvent,
	CodingAuthStatus,
	CodingCatalog,
	CodingHarnessInfo,
	CodingSessionSnapshot,
	CodingSettings,
} from './coding_types';
export type { DataApi } from './data_types';
export type { TerminalApi } from './terminal';
export type { BrowserPaneApi } from './browser';
export type { AuthApi } from './auth_types';
export type { CloudApi } from './cloud_types';
export type { WorkspacesApi } from './workspaces_types';

export interface WindowApi {
	minimize: () => void;
	maximize: () => void;
	close: () => void;
	openMain: () => void;
	// Shows a page of the main window, such as settings/general, from another window.
	showRoute: (route: string) => void;
	openStart: () => void;
	// Shows the window with only the bots.
	openBots: () => void;
	// Shows the window with only the channels.
	openChannels: () => void;
	popupMenu: () => void;
	showContextMenu: (items: ContextMenuDescriptor[]) => Promise<string | null>;
	confirmSignOut: () => Promise<boolean>;
	confirmDelete: (message: string, detail: string) => Promise<boolean>;
	confirmSwitch: (message: string, detail: string, confirmLabel?: string) => Promise<boolean>;
	isMaximized: () => Promise<boolean>;
	onMaximizeChange: (callback: (isMaximized: boolean) => void) => () => void;
	isFullScreen: () => Promise<boolean>;
	getSize: () => Promise<import('./window_size').WindowSize>;
	setSize: (size: import('./window_size').WindowSize) => Promise<void>;
	zoom: (factor: import('./app_types').ZoomFactor) => void;
	onFullScreenChange: (callback: (isFullScreen: boolean) => void) => () => void;
	setNavigationBarOptions: (options: AppNavigationBarOptions | null) => void;
	onNavigationBarOptionsChanged: (
		callback: (options: AppNavigationBarOptions | null) => void
	) => () => void;
	clickNavigationBarButton: (buttonId: string) => void;
	onNavigationBarButtonClick: (callback: (buttonId: string) => void) => () => void;
	setNavigationBarSidebarWidth: (width: number | null) => void;
	onNavigationBarSidebarWidthChanged: (callback: (width: number | null) => void) => () => void;
	onOpenRoute: (callback: (route: string) => void) => () => void;
}

export interface AgentApi {
	send: (
		message: string,
		options?: AgentRunOptions,
		onEvent?: (event: AgentResponseEvent) => void
	) => Promise<string>;
	onResponse: (listener: (event: AgentResponseEvent) => void) => () => void;
	cancel: (runId: string) => Promise<boolean>;
	followUp: (runId: string, followUp: import('./agent_types').AgentFollowUp) => Promise<boolean>;
	cancelFollowUp: (runId: string, id: string) => Promise<boolean>;
	respondToolPermission: (
		scope: AgentToolPermissionScope,
		decision: AgentToolPermissionDecision
	) => Promise<boolean>;
	respondUserInput: (
		scope: AgentUserInputScope,
		answers: AgentUserInputAnswer[]
	) => Promise<boolean>;
	getPromptInputCapabilities: (model?: { providerId: string; modelId: string } | { harness: string }) => Promise<AgentPromptInputCapabilities | null>;
	getContextWindow: () => Promise<{ providerId: string; modelId: string; contextWindow?: number }>;
	// elsewhere: the channel chats of every other workspace that is not a sealed case.
	listSessions: (includeAll?: boolean, elsewhere?: boolean) => Promise<AgentSessionSummary[]>;
	getRunInsights: (sessionId: string, run: string | number) => Promise<AgentRunInsights | null>;
	getSpendReport: () => Promise<import('./agent_types').AgentSpendReport>;
	getSpendSummary: () => Promise<import('./agent_types').AgentSpendSummary>;
	getCredits: (sessionId: string) => Promise<number>;
	getFolder: (sessionId: string) => Promise<string | undefined>;
	openFolder: (sessionId: string) => Promise<void>;
	// The git repository of the folder a chat works in.
	getRepository: (sessionId: string) => Promise<import('./git').GitRepository | undefined>;
	getPullRequest: (sessionId: string) => Promise<import('./git').GitPullRequest | undefined>;
	// A new chat, with the same bot, in the branch's worktree; a branch without one gets it, and a new name becomes a branch.
	startWorktree: (sessionId: string, branch: string) => Promise<{ sessionId: string; botId?: string }>;
	// Switches the chat's folder to the branch, for every chat that works there; a new name becomes a branch.
	switchBranch: (sessionId: string, branch: string) => Promise<void>;
	// Adds files to the next commit or takes them out again; every changed file without paths.
	stageFiles: (sessionId: string, staged: boolean, paths?: readonly string[]) => Promise<void>;
	commitFiles: (sessionId: string, message: string) => Promise<void>;
	fetchBranch: (sessionId: string) => Promise<void>;
	// Fetches, then moves the branch on to its remote when it has no commits of its own.
	pullBranch: (sessionId: string) => Promise<void>;
	pushBranch: (sessionId: string) => Promise<void>;
	searchSessions: (query: string) => Promise<AgentSessionSearchResult[]>;
	viewSession: (sessionId: string | null) => Promise<void>;
	onOpenSession: (
		listener: (target: { sessionId: string; workspaceId: string }) => void
	) => () => void;
	onSessionsChanged: (listener: () => void) => () => void;
	onRunStarted: (listener: (run: { sessionId: string; workspaceId: string }) => void) => () => void;
	openSessionsFolder: () => Promise<void>;
	openSessionFolder: (sessionId: string) => Promise<void>;
	renameSession: (sessionId: string, title: string) => Promise<void>;
	pinSession: (sessionId: string, pinned: boolean) => Promise<void>;
	// harness: the coding agent that answers in the chat in place of the model; agents: one can be picked for it.
	getSessionModel: (sessionId: string) => Promise<(ChatModel & { effort?: ModelReasoningEffort; agents?: boolean }) | undefined>;
	setSessionModel: (sessionId: string, model: { providerId: string; modelId: string } | { harness: ChatHarness }) => Promise<boolean>;
	moveSession: (sessionId: string, workspaceId: string) => Promise<void>;
	categorizeSession: (sessionId: string, category: string | null) => Promise<void>;
	getCategories: (workspaceId?: string) => Promise<ChatCategories | null>;
	setCategories: (categories: ChatCategories, workspaceId?: string) => Promise<void>;
	archiveSession: (sessionId: string, archived: boolean) => Promise<void>;
	getLastMessages: (sessionId: string) => Promise<AgentHistoryMessage[]>;
	getSessionSnapshot: (sessionId: string) => Promise<AgentSessionSnapshot>;
	compactSession: (sessionId: string) => Promise<AgentCompactSessionResult>;
	editUserMessage: (
		sessionId: string,
		userOffsetFromEnd: number,
		content?: string
	) => Promise<boolean>;
	rateMessage: (sessionId: string, runId: string, rating: 'good' | 'bad' | null) => Promise<boolean>;
	clearMessages: (sessionId: string) => Promise<void>;
	deleteSession: (sessionId: string) => Promise<void>;
	getWorkspaceLocation: () => Promise<string>;
	listWorkspaceFiles: (bot?: string) => Promise<WorkspaceTreeEntry[]>;
	onWorkspaceChanged: (callback: (event: WorkspaceChangeEvent) => void) => () => void;
	readWorkspaceFile: (filePath: string, workspaceId?: string) => Promise<string>;
	readPromptFile: (filePath: string) => Promise<Uint8Array>;
	savePromptFile: (name: string, data: Uint8Array, sessionId: string) => Promise<string>;
	dropPromptFile: (filePath: string) => Promise<void>;
	holdPromptFiles: (drafts: Record<string, string[]>, anonymous: Record<string, string[]>) => void;
	readWorkspaceAsset: (filePath: string) => Promise<WorkspaceAsset>;
	writeWorkspaceFile: (filePath: string, content: string, workspaceId?: string) => Promise<void>;
	leaveWorkspaceFile: (filePath: string, content: string, expected: string, workspaceId?: string) => boolean;
	writeWorkspaceMarkdown: (filePath: string, content: string) => Promise<void>;
	importWorkspaceAsset: (documentPath: string, name: string, data: Uint8Array) => Promise<string>;
	cleanWorkspaceAssets: (documentPath: string) => Promise<number>;
	createWorkspaceFile: (parentPath: string, name: string) => Promise<string>;
	duplicateWorkspaceFile: (filePath: string) => Promise<string>;
	archiveWorkspaceEntry: (entryPath: string, action: 'compress' | 'extract' | 'export-downloads' | 'export-choose') => Promise<string>;
	createWorkspaceDirectory: (parentPath: string, name: string) => Promise<string>;
	moveWorkspaceEntry: (sourcePath: string, destinationDirectoryPath: string) => Promise<string>;
	transferWorkspaceEntry: (sourcePath: string, workspaceId: string, mode: 'move' | 'copy', collision?: 'keep' | 'replace') => Promise<'done' | 'exists'>;
	importWorkspaceEntries: (destinationDirectoryPath: string, sourcePaths?: string[]) => Promise<string[]>;
	renameWorkspaceEntry: (sourcePath: string, name: string) => Promise<string>;
	revealWorkspaceEntry: (entryPath: string) => Promise<void>;
	deleteWorkspaceFile: (filePath: string) => Promise<void>;
	deleteWorkspaceDirectory: (directoryPath: string) => Promise<void>;
	getProvider: () => Promise<PublicProvider | undefined>;
	setProvider: (provider: PublicProvider) => Promise<boolean>;
	getModelId: () => Promise<string | undefined>;
	setModelId: (modelId: string) => Promise<boolean>;
	getModelOptions: () => Promise<Record<string, unknown>>;
	getModelScope: () => Promise<{ overridden: boolean }>;
	clearModel: () => Promise<void>;
	setModelOptions: (options: Record<string, unknown>) => Promise<Record<string, unknown>>;
	getRunBudget: () => Promise<import('./agent_types').AgentRunBudget>;
	setRunBudget: (budget: import('./agent_types').AgentRunBudget) => Promise<import('./agent_types').AgentRunBudget>;
	getCompactModel: () => Promise<import('./agent_types').AgentMediaModelSettings>;
	setCompactModel: (
		settings: import('./agent_types').AgentMediaModelSettings
	) => Promise<import('./agent_types').AgentMediaModelSettings>;
	getSubagentModel: () => Promise<import('./agent_types').AgentMediaModelSettings>;
	setSubagentModel: (
		settings: import('./agent_types').AgentMediaModelSettings
	) => Promise<import('./agent_types').AgentMediaModelSettings>;
	getToolModel: (
		kind: import('./agent_types').AgentToolModelKind,
		profileId?: AgentToolProfileId
	) => Promise<import('./agent_types').AgentMediaModelSettings>;
	setToolModel: (
		kind: import('./agent_types').AgentToolModelKind,
		settings: import('./agent_types').AgentMediaModelSettings,
		profileId?: AgentToolProfileId
	) => Promise<import('./agent_types').AgentMediaModelSettings>;
	getToolProfile: (profileId: AgentToolProfileId) => Promise<AgentToolProfile>;
	setToolProfileTool: (
		profileId: AgentToolProfileId,
		tool: AgentToolReference,
		settings: AgentToolConfiguration
	) => Promise<AgentToolProfile>;
	policyGet: () => Promise<PermissionsView>;
	policySet: (permissions: PermissionsSchema) => Promise<PermissionsView>;
	policyReset: () => Promise<PermissionsView>;
	policyGrants: () => Promise<Record<AgentToolProfileId, import('./agent_tools').AgentToolGrant[]>>;
	policyRevoke: (
		profileId: AgentToolProfileId
	) => Promise<Record<AgentToolProfileId, import('./agent_tools').AgentToolGrant[]>>;
	policyUses: () => Promise<import('./agent_tools').AgentToolUse[]>;
	policyPickDirectory: () => Promise<string | undefined>;
	policyNormalizeDirectory: (value: string) => Promise<string>;
	ragIndex: () => Promise<RagIndexResult>;
	ragGetStatus: () => Promise<RagStatus>;
	ragCancelIndex: () => Promise<void>;
	ragGetConfiguration: () => Promise<RagConfiguration>;
	ragSaveConfiguration: (configuration: RagConfiguration) => Promise<RagConfiguration>;
	ragSearch: (query: string, topK?: number) => Promise<RagMatch[]>;
	ragPickFolder: () => Promise<string | undefined>;
}

export type CoderApi = CodingApi;

export interface CodingApi {
	setApiKey: (key: string, runtime?: CoderHarness, provider?: string) => Promise<void>;
	savedKeys: () => Promise<import('./coding_types').CodingAccount[]>;
	listHarnesses: (versions?: boolean) => Promise<CodingHarnessInfo[]>;
	getSettings: (runtime?: CoderHarness) => Promise<CodingSettings>;
	saveSettings: (settings: CodingSettings) => Promise<CodingSettings>;
	listModels: (runtime?: CoderHarness, terminal?: boolean) => Promise<CodingCatalog>;
	listCommands: (runtime?: CoderHarness) => Promise<import('./coding_types').CodingCommand[]>;
	connect: (
		onEvent?: (event: CodingAuthEvent) => void,
		runtime?: CoderHarness
	) => Promise<CodingAuthStatus>;
	cancelLogin: () => Promise<boolean>;
	answerLogin: (answer: string, provider?: string) => Promise<boolean>;
	disconnect: (runtime?: CoderHarness, account?: string) => Promise<void>;
	onAccountChanged: (listener: (runtime: string) => void) => () => void;
	activity: () => Promise<import('./coding_types').CodingActivity>;
	onActivityChanged: (listener: () => void) => () => void;
	respondActivity: (requestId: string, approved: boolean) => Promise<boolean>;
	stopActivity: (sessionId: string) => Promise<boolean>;
	resumeActivity: (sessionId: string) => Promise<boolean>;
	sendActivity: (sessionId: string, text: string) => Promise<boolean>;
	deleteActivity: (sessionId: string) => Promise<boolean>;
	activityLog: (sessionId: string) => Promise<CodingSessionSnapshot>;
}

export interface TaskApi {
	list: () => Promise<TaskSchedule[]>;
	status: () => Promise<TaskStatus[]>;
	create: (request: TaskScheduleCreateRequest) => Promise<TaskSchedule>;
	update: (scheduleId: string, request: TaskScheduleUpdateRequest) => Promise<TaskSchedule>;
	history: (scheduleId: string) => Promise<AgentSessionSummary[]>;
	inbox: () => Promise<TaskReport[]>;
	markRead: (scheduleId: string, at?: string) => Promise<TaskSchedule>;
	acceptProposal: (scheduleId: string, proposalId: string, reviewed: string) => Promise<TaskProposal>;
	discardProposal: (scheduleId: string, proposalId: string) => Promise<TaskProposal>;
	inspectProposal: (scheduleId: string, proposalId: string, file: string) => Promise<string>;
	runNow: (scheduleId: string) => Promise<TaskScheduledTask>;
	stop: (scheduleId: string) => Promise<void>;
	delete: (scheduleId: string) => Promise<void>;
	approve: (scheduleId: string, seen: string) => Promise<TaskSchedule>;
	getRuntime: () => Promise<TaskRuntime | undefined>;
	setRuntime: (
		providerId: string,
		modelId: string,
		options?: Record<string, unknown>
	) => Promise<TaskRuntime>;
	webhookGenerate: (scheduleId: string) => Promise<{ token: string; port?: number }>;
	webhookRemove: (scheduleId: string) => Promise<void>;
	webhookPort: () => Promise<number | undefined>;
	webhookRead: (scheduleId: string) => Promise<{ port: number; token: string }>;
}

export interface SkillsApi {
	list: () => Promise<SkillInfo[]>;
	load: (name: string) => Promise<SkillLoadResult | undefined>;
	import: () => Promise<SkillImportResult | undefined>;
	download: (name: string) => Promise<SkillDownloadResult | undefined>;
	delete: (name: string) => Promise<SkillDeleteResult>;
	openRoot: () => Promise<void>;
	getRoot: () => Promise<string>;
	sources: () => Promise<SkillSourceInfo[]>;
	setSourceEnabled: (id: string, enabled: boolean) => Promise<void>;
	addSource: () => Promise<string | undefined>;
	removeSource: (id: string) => Promise<void>;
}

export interface PluginsApi {
	list: () => Promise<PluginInfo[]>;
	installUrl: (url: string) => Promise<PluginInfo>;
	available: () => Promise<AvailablePlugin[]>;
	installCatalog: (id: string) => Promise<PluginInfo>;
	cancelInstall: (id: string) => Promise<void>;
	onInstallProgress: (callback: (progress: PluginInstallProgress) => void) => () => void;
	remove: (id: string) => Promise<void>;
	open: (id: string) => Promise<void>;
	setEnabled: (id: string, enabled: boolean) => Promise<void>;
	getSettings: (id: string) => Promise<Record<string, string>>;
	saveSettings: (id: string, key: string, value: string | null) => Promise<void>;
	traffic: () => Promise<PluginTraffic[]>;
}

export interface ScriptsApi {
	list: () => Promise<PluginScriptInfo[]>;
	render: (name: string, input: unknown, theme: 'light' | 'dark') => Promise<string>;
	frame: (html: string) => Promise<string>;
	getSettings: (name: string) => Promise<Record<string, string>>;
	saveSettings: (name: string, values: Record<string, string>) => Promise<void>;
	runs: () => Promise<ScriptRun[]>;
	runLog: (id: string) => Promise<string>;
	stopRun: (id: string) => Promise<boolean>;
	onRunsChanged: (listener: () => void) => () => void;
}

export interface EventsApi {
	board: () => Promise<BoardEntry[]>;
	onChanged: (listener: () => void) => () => void;
}

export interface ServicesApi {
	list: () => Promise<CatalogWebSearch[]>;
}

export interface McpApi {
	list: () => Promise<McpSettings>;
	get: (id: string) => Promise<McpSettings>;
	save: (input: McpSettings) => Promise<McpSettings>;
	upsert: (id: string, input: McpData) => Promise<McpSettings>;
	registry: () => Promise<McpRegistry>;
	importLocal: () => Promise<McpLocalImportResult | undefined>;
	configureLocal: (id: string, input: McpStdioData) => Promise<McpServerInfo>;
	getRoot: () => Promise<string>;
	openRoot: () => Promise<void>;
	test: (id: string) => Promise<McpTestResult>;
	catalog: (id: string) => Promise<McpTestResult | undefined>;
	setToolPermission: (
		id: string,
		toolName: string,
		permission: import('./agent_tools').AgentToolPermission
	) => Promise<void>;
	oauthStatus: (id: string) => Promise<boolean>;
	oauthStart: (id: string, force?: boolean) => Promise<McpOAuthStart>;
}

export interface DriveApi {
	status: () => Promise<boolean>;
	connect: () => Promise<void>;
	list: (query?: string, meetOnly?: boolean) => Promise<DriveFile[]>;
	read: (id: string) => Promise<{ file: DriveFile; content: string }>;
	create: (input: DriveCreateInput) => Promise<DriveFile>;
	update: (id: string, input: DriveUpdateInput) => Promise<DriveFile>;
	trash: (id: string) => Promise<void>;
	download: (id: string) => Promise<string>;
	chooseFolder: () => Promise<string | undefined>;
	sync: (folderPath: string) => Promise<DriveSyncResult>;
}

export interface ProviderApi {
	get: (
		id: string,
		kind: Exclude<ProviderCredentialKind, 'search_engines'>
	) => Promise<SavedProvider | undefined>;
	set: (input: ProviderCredentialSaveInput) => Promise<SavedProvider | undefined>;
	remove: (id: string, kind: Exclude<ProviderCredentialKind, 'search_engines'>) => Promise<void>;
	list: (kind?: Exclude<ProviderCredentialKind, 'search_engines'>) => Promise<SavedProvider[]>;
	listCustomModels: (input: CustomModelsInput) => Promise<string[]>;
	listModels: (providerId: string, refresh?: boolean) => Promise<ProviderModel[]>;
	listEnabledPlugins: () => Promise<EnabledPluginProviders>;
	setPluginEnabled: (
		kind: PluginProviderKind,
		id: string,
		enabled: boolean
	) => Promise<EnabledPluginProviders>;
	getModelProviders: () => Promise<PublicProvider[]>;
	getDatabaseProviders: () => Promise<PublicProvider[]>;
	/** Signs in through the provider's browser login and saves the token as its key. */
	login: (id: string) => Promise<SavedProvider>;
}

export interface StorageApi {
	listProviders: () => Promise<StorageProvider[]>;
	saveProvider: (input: StorageProviderInput) => Promise<StorageProvider>;
	removeProvider: (id: string) => Promise<boolean>;
	getNextRun: () => Promise<string | undefined>;
	getSettings: () => Promise<StorageSyncSettings>;
	saveSettings: (settings: StorageSyncSettings) => Promise<StorageSyncSettings>;
	syncFolders: () => Promise<StorageSyncFolder[]>;
	pickFolders: () => Promise<string[]>;
	/** The backed-up folders stored under a bare name another folder may share; nothing is deleted from those. */
	sharedRoots: () => Promise<{ path: string; prefix: string }[]>;
	/** Lets files deleted in the folder be deleted from its place in the bucket. */
	adoptRoot: (folder: string) => Promise<void>;
	getOperationStatus: () => Promise<StorageOperationStatus | undefined>;
	onOperationStatusChanged: (callback: (status: StorageOperationStatus) => void) => () => void;
	backup: () => Promise<StorageOperationStatus>;
	stop: () => Promise<void>;
	restore: () => Promise<StorageOperationStatus>;
}

export interface DatabaseApi {
	list: () => Promise<VectorDatabaseService[]>;
	getConfiguration: () => Promise<DatabaseConfiguration>;
	saveConfiguration: (configuration: DatabaseConfiguration) => Promise<DatabaseConfiguration>;
	hasKey: (script: string) => Promise<string>;
	saveKey: (script: string, apiKey: string) => Promise<void>;
}

export interface AppsApi {
	getSettings(appId: string): Promise<import('./app_window_settings').ResolvedAppWindowSettings>;
	setSettings(
		appId: string,
		settings: import('./app_window_settings').AppWindowSettings
	): Promise<import('./app_window_settings').ResolvedAppWindowSettings>;
	list: () => Promise<App[]>;
	open: (appId: string) => Promise<void>;
	openRoot: () => Promise<void>;
	delete: (appId: string) => Promise<boolean>;
	addDebug: (folderPath: string) => Promise<App>;
	selectDebugPath: () => Promise<string | undefined>;
	getStoreValue: (appId: string, key: string) => Promise<AppStoreValue | undefined>;
	setStoreValue: (appId: string, key: string, value: AppStoreValue) => Promise<void>;
	deleteStoreValue: (appId: string, key: string) => Promise<void>;
}

export interface SearchApi {
	getSettings: () => Promise<SearchSettings>;
	listProviders: () => Promise<SavedProvider[]>;
	saveEngine: (engineId: SearchEngineId, input: SearchEngineInput) => Promise<SearchSettings>;
	removeEngine: (engineId: SearchEngineId) => Promise<SearchSettings>;
}

export interface RecorderApi {
	microphone: {
		complete: (result: RecorderCaptureResult) => Promise<void>;
		chunk: (chunk: RecorderCaptureChunk) => Promise<void>;
		onCommand: (callback: (command: RecorderCommand) => void) => () => void;
		onEvent: (callback: (recording: Recording) => void) => () => void;
	};
	camera: {
		complete: (result: RecorderCaptureResult) => Promise<void>;
		chunk: (chunk: RecorderCaptureChunk) => Promise<void>;
		onCommand: (callback: (command: RecorderCommand) => void) => () => void;
		onEvent: (callback: (recording: Recording) => void) => () => void;
	};
	screen: {
		complete: (result: RecorderCaptureResult) => Promise<void>;
		chunk: (chunk: RecorderCaptureChunk) => Promise<void>;
		onCommand: (callback: (command: RecorderCommand) => void) => () => void;
		onEvent: (callback: (recording: Recording) => void) => () => void;
	};
}

export interface ModelsApi {
	embedding: {
		createEmbedding: (request: EmbeddingRequest) => Promise<EmbeddingResult>;
		getProviderId: () => Promise<string | undefined>;
		setProviderId: (providerId: string) => Promise<void>;
		getModelId: () => Promise<string | undefined>;
		setModelId: (modelId: string) => Promise<void>;
	};
	image: {
		createImage: (request: ImageRequest) => Promise<ImageResult>;
		getOptions: () => Promise<Record<string, unknown>>;
		setOptions: (options: Record<string, unknown>) => Promise<Record<string, unknown>>;
		getProviderId: () => Promise<string | undefined>;
		setProviderId: (providerId: string) => Promise<void>;
		getModelId: () => Promise<string | undefined>;
		setModelId: (modelId: string) => Promise<void>;
	};
	sound: {
		createSound: (request: SoundRequest) => Promise<SoundResult>;
		listSounds: () => Promise<SoundFile[]>;
		getOptions: () => Promise<Record<string, unknown>>;
		setOptions: (options: Record<string, unknown>) => Promise<Record<string, unknown>>;
		getProviderId: () => Promise<string | undefined>;
		setProviderId: (providerId: string) => Promise<void>;
		getModelId: () => Promise<string | undefined>;
		setModelId: (modelId: string) => Promise<void>;
	};
	text: {
		generateText: (request: TextRequest) => Promise<string>;
		streamText: (id: string, request: TextRequest, onDelta: (delta: string) => void) => Promise<{ stopReason?: string }>;
		cancelStream: (id: string) => Promise<void>;
		getProviderId: () => Promise<string | undefined>;
		setProviderId: (providerId: string) => Promise<void>;
		getModelId: () => Promise<string | undefined>;
		setModelId: (modelId: string) => Promise<void>;
	};
	transcribe: {
		transcribe: (request: SttTranscriptionRequest) => Promise<SttTranscriptionResult>;
		startRealtime: (request?: SttRealtimeStartRequest) => Promise<SttRealtimeSession>;
		appendRealtimeAudio: (sessionId: string, audio: string) => Promise<void>;
		finishRealtime: (sessionId: string) => Promise<void>;
		cancelRealtime: (sessionId: string) => Promise<void>;
		onRealtimeEvent: (callback: (event: SttRealtimeEvent) => void) => () => void;
		getSelection: (mode?: SttSelectionMode) => Promise<SttModelSelection | undefined>;
		listProviders: () => Promise<PublicProvider[]>;
		listModels: (providerId: string) => Promise<ProviderModel[]>;
		saveSelection: (
			providerId: string,
			modelId: string,
			mode?: SttSelectionMode
		) => Promise<boolean>;
		getProviderId: () => Promise<string | undefined>;
		setProviderId: (providerId: string) => Promise<void>;
		getModelId: () => Promise<string | undefined>;
		setModelId: (modelId: string) => Promise<void>;
	};
	video: {
		createVideo: (request: VideoRequest) => Promise<VideoResult>;
		getOptions: () => Promise<Record<string, unknown>>;
		setOptions: (options: Record<string, unknown>) => Promise<Record<string, unknown>>;
		getProviderId: () => Promise<string | undefined>;
		setProviderId: (providerId: string) => Promise<void>;
		getModelId: () => Promise<string | undefined>;
		setModelId: (modelId: string) => Promise<void>;
	};
	voice: {
		synthesize: (request: SpeechSynthesisRequest) => Promise<SpeechSynthesisResult>;
		createVoice: (request: SpeechSynthesisRequest) => Promise<SpeechSynthesisResult & { path: string }>;
		getOptions: () => Promise<Record<string, unknown>>;
		setOptions: (options: Record<string, unknown>) => Promise<Record<string, unknown>>;
		getProviderId: () => Promise<string | undefined>;
		setProviderId: (providerId: string) => Promise<void>;
		getModelId: () => Promise<string | undefined>;
		setModelId: (modelId: string) => Promise<void>;
	};
	realtimeVoice: {
		getSetup: () => Promise<RealtimeVoiceSetup>;
		setSetup: (request: RealtimeVoiceSetupRequest) => Promise<RealtimeVoiceSetup>;
		startSession: (request: RealtimeVoiceStartRequest) => Promise<RealtimeVoiceSession>;
		appendAudio: (sessionId: string, audio: string) => Promise<void>;
		interruptSession: (sessionId: string) => Promise<void>;
		stopSession: (sessionId: string) => Promise<void>;
		continueAsText: (sessionId: string) => Promise<void>;
		onSessionEvent: (callback: (event: RealtimeVoiceEvent) => void) => () => void;
		getOptions: () => Promise<Record<string, unknown>>;
		setOptions: (options: Record<string, unknown>) => Promise<Record<string, unknown>>;
		getProviderId: () => Promise<string | undefined>;
		setProviderId: (providerId: string) => Promise<void>;
		getModelId: () => Promise<string | undefined>;
		setModelId: (modelId: string) => Promise<void>;
	};
}

export interface AppApi extends AppStorageApi {
	onShortcut: (callback: (shortcut: import('./app_types').ShortcutId) => void) => () => void;
	models: () => Promise<CatalogModel[]>;
	vectorDatabases: () => Promise<CatalogService[]>;
	storages: () => Promise<CatalogStorage[]>;
	mcps: () => Promise<CatalogService[]>;
	/** Fires when ~/.kucedr/providers changes on disk; returns an unsubscribe function. */
	onModelsChanged: (callback: () => void) => () => void;
	getPathForFile: (file: File, picked?: boolean) => string;
	openAppDataFolder: () => Promise<void>;
	openDataFolder: () => Promise<void>;
	getActivity: () => Promise<import('./app_types').ActivityDay[]>;
	openProvidersFolder: () => Promise<void>;
	openExternalUrl: (url: string) => Promise<void>;
	unfurlUrl: (url: string) => Promise<import('./app_types').UrlMetadata>;
	setTrayEnabled: (enabled: boolean) => Promise<void>;
	getTrayEnabled: () => Promise<boolean>;
	getLaunchState: () => Promise<AppLaunchState>;
	onTrayEnabledChanged: (callback: (enabled: boolean) => void) => () => void;
	getPrivacy: () => Promise<import('./privacy').PrivacyState>;
	messagingStatus: () => Promise<import('./messaging').MessagingStatus>;
	messagingSet: (enabled: boolean) => Promise<import('./messaging').MessagingStatus>;
	channelsState: () => Promise<import('./channel').ChannelsState>;
	// Switching a channel on again restarts it, which is how a changed setting takes effect.
	channelsEnable: (id: string, enabled: boolean) => Promise<import('./channel').ChannelsState>;
	channelsCode: (id: string) => Promise<string>;
	channelsUnlink: (id: string, sender: string) => Promise<import('./channel').ChannelsState>;
	// Another channel of the plugin's chat app, for another account; only such an added one can be removed.
	channelsAdd: (plugin: string) => Promise<import('./channel').ChannelsState>;
	channelsRemove: (id: string) => Promise<import('./channel').ChannelsState>;
	channelsPicks: (id: string, picks: import('./channel').ChannelPicks) => Promise<import('./channel').ChannelsState>;
	// The bot an added channel talks to in place of the main agent, or none; another bot starts a new chat.
	channelsBot: (id: string, bot: string | null) => Promise<import('./channel').ChannelsState>;
	onChannelsChanged: (callback: () => void) => () => void;
	setPrivacy: (enabled: boolean) => Promise<import('./privacy').PrivacyState>;
	onPrivacyChanged: (callback: (state: import('./privacy').PrivacyState) => void) => () => void;
	restart: () => Promise<void>;
	getVault: () => Promise<import('./vault').VaultState>;
	setVault: (enabled: boolean) => Promise<import('./vault').VaultState>;
	getAvailableUpdate: () => Promise<string | null>;
	installUpdate: () => Promise<void>;
	onUpdateAvailable: (callback: (version: string | null) => void) => () => void;
	setUpdateChannel: (channel: import('./app_types').UpdateChannel) => Promise<void>;
	getUpdateChannel: () => Promise<import('./app_types').UpdateChannel>;
	setChatFullWidth: (enabled: boolean) => Promise<void>;
	getChatFullWidth: () => Promise<boolean>;
	onChatFullWidthChanged: (callback: (enabled: boolean) => void) => () => void;
	setKeepAwake: (enabled: boolean) => Promise<void>;
	getKeepAwake: () => Promise<boolean>;
	onKeepAwakeChanged: (callback: (enabled: boolean) => void) => () => void;
	setFollows: (window: import('./follows').FollowingWindow, enabled: boolean) => Promise<void>;
	getFollows: (window: import('./follows').FollowingWindow) => Promise<boolean>;
	onFollowsChanged: (callback: (follows: import('./follows').Follows) => void) => () => void;
	getLock: () => Promise<import('./lock').LockState>;
	setLock: (update: import('./lock').LockUpdate) => Promise<import('./lock').LockState>;
	remoteImage: (url: string) => Promise<string>;
	getSites: () => Promise<import('./sites').CommandSites>;
	setSites: (sites: import('./sites').CommandSites) => Promise<import('./sites').CommandSites>;
	getMask: () => Promise<import('./mask').MaskSettings>;
	setMask: (settings: import('./mask').MaskSettings) => Promise<import('./mask').MaskSettings>;
	getKeepLess: () => Promise<boolean>;
	setKeepLess: (enabled: boolean) => Promise<boolean>;
	getPriceOverride: (
		providerId: string,
		modelId: string
	) => Promise<import('./model_types').ModelPriceOverride | null>;
	setPriceOverride: (
		providerId: string,
		modelId: string,
		override: Omit<import('./model_types').ModelPriceOverride, 'date'> | null
	) => Promise<import('./model_types').ModelPriceOverride | null>;
	hidden: (text: string) => Promise<import('./mask').HiddenValue[]>;
	unlock: (passphrase: string) => Promise<import('./lock').LockState>;
	unlockWithTouchId: () => Promise<import('./lock').LockState>;
	resetLock: () => Promise<import('./lock').LockState>;
	unlockWithHello: () => Promise<import('./lock').LockState>;
	refreshHello: () => Promise<import('./lock').LockState>;
	lockNow: () => Promise<import('./lock').LockState>;
	onLockChanged: (callback: (state: import('./lock').LockState) => void) => () => void;
	setSoundFeedbackEnabled: (enabled: boolean) => Promise<void>;
	getSoundFeedbackEnabled: () => Promise<boolean>;
	onSoundFeedbackEnabledChanged: (callback: (enabled: boolean) => void) => () => void;
	setNotificationsEnabled: (enabled: boolean) => Promise<void>;
	notify: (body: string) => Promise<void>;
	getNotificationsEnabled: () => Promise<boolean>;
	setChatOutline: (enabled: boolean) => Promise<void>;
	getChatOutline: () => Promise<boolean>;
	onChatOutlineChanged: (callback: (enabled: boolean) => void) => () => void;
	setAnonymousMode: (sessionId: string, enabled: boolean) => Promise<void>;
	getAnonymousMode: (sessionId: string) => Promise<boolean>;
	setChatTextSize: (size: import('./app_types').ChatTextSize) => Promise<void>;
	getChatTextSize: () => Promise<import('./app_types').ChatTextSize>;
	onChatTextSizeChanged: (
		callback: (size: import('./app_types').ChatTextSize) => void
	) => () => void;
	setFont: (font: import('./app_types').AppFont) => Promise<void>;
	getFont: () => Promise<import('./app_types').AppFont>;
	onFontChanged: (callback: (font: import('./app_types').AppFont) => void) => () => void;
	setIconStroke: (stroke: number) => Promise<void>;
	getIconStroke: () => Promise<number>;
	onIconStrokeChanged: (callback: (stroke: number) => void) => () => void;
	setZoomFactor: (factor: import('./app_types').ZoomFactor) => Promise<void>;
	getZoomFactor: () => Promise<import('./app_types').ZoomFactor>;
	onZoomFactorChanged: (
		callback: (factor: import('./app_types').ZoomFactor) => void
	) => () => void;
	getWorkspaceImageModel: () => Promise<{ providerId: string; modelId: string }>;
	setWorkspaceImageModel: (model: { providerId: string; modelId: string }) => Promise<void>;
	getWorkspaceVoiceModel: () => Promise<{ providerId: string; modelId: string }>;
	setWorkspaceVoiceModel: (model: { providerId: string; modelId: string }) => Promise<void>;
	getWorkspaceModelOptions: () => Promise<Record<string, Record<string, string>>>;
	setWorkspaceModelOption: (option: { key: string; name: string; value: string }) => Promise<void>;
	getWorkspaceModel: () => Promise<{ providerId: string; modelId: string }>;
	setWorkspaceModel: (model: { providerId: string; modelId: string }) => Promise<void>;
	setWorkspaceWideContent: (enabled: boolean) => Promise<void>;
	getWorkspaceWideContent: () => Promise<boolean>;
	getSidebarTranslucency: () => Promise<boolean>;
	setSidebarTranslucency: (enabled: boolean) => Promise<void>;
	exportDocument: (name: string, format: 'md' | 'html' | 'pdf' | 'csv', content: string) => Promise<boolean>;
	setWorkspaceReader: (reader: import('./app_types').WorkspaceReader) => Promise<void>;
	getWorkspaceReader: () => Promise<import('./app_types').WorkspaceReader>;
	setLanguage: (language: AppLanguage) => Promise<void>;
	getLanguage: () => Promise<AppLanguage>;
	onLanguageChanged: (callback: (language: AppLanguage) => void) => () => void;
	setTheme: (theme: AppTheme) => Promise<void>;
	getTheme: () => Promise<AppTheme>;
	getThemeData: () => Promise<AppThemeData>;
	themes: () => Promise<import('./plugin_types').PluginTheme[]>;
	getSelectedTheme: () => Promise<import('./plugin_types').ThemeSelection | null>;
	setSelectedTheme: (selection: import('./plugin_types').ThemeSelection | null) => Promise<void>;
	onThemesChanged: (callback: () => void) => () => void;
	getSandboxStatus: () => Promise<SandboxStatus>;
	setupSandbox: () => Promise<SandboxStatus>;
	/**
	 * Fires when theme mode or resolved dark-mode state changes.
	 * Returns a cleanup function to remove the listener.
	 */
	onThemeModeChanged: (callback: (theme: AppThemeData) => void) => () => void;
	onMicrophoneInputChanged: (callback: (inputId: string) => void) => () => void;
	getMicrophoneInputId: () => Promise<string>;
	setMicrophoneInputId: (inputId: string) => Promise<void>;
	getMicrophonePermission: () => Promise<MicrophonePermissionSettings>;
	requestMicrophonePermission: () => Promise<MicrophonePermissionSettings>;
	openSystemPreference: (pane: SystemPreferencePaneId) => Promise<void>;
	getCameraPermission: () => Promise<CameraPermissionSettings>;
	requestCameraPermission: () => Promise<CameraPermissionSettings>;
	getScreenCapturePermission: () => Promise<ScreenCapturePermissionSettings>;
	requestScreenCapturePermission: () => Promise<ScreenCapturePermissionSettings>;
	requestNotificationPermission: () => Promise<'unknown'>;
	requestLocalNetworkPermission: () => Promise<'unknown'>;
	asksForLocalNetwork: boolean;
	openVideo: (path: string) => Promise<void>;
	showImageContextMenu: (path: string) => Promise<void>;
	showVideoContextMenu: (path: string) => Promise<void>;
	showAudioContextMenu: (path: string) => Promise<void>;
	/** Pick a provider folder and copy it into the providers catalog; null when canceled. */
	uploadProvider: () => Promise<string | null>;
}

export interface LibraryApi {
	list: () => Promise<import('./library_types').LibraryFile[]>;
	add: (
		paths: string[],
		destinationFolder?: string
	) => Promise<import('./library_types').LibraryFile[]>;
	select: (
		destinationFolder?: string
	) => Promise<import('./library_types').LibraryFile[] | undefined>;
	createFolder: (name: string, parent?: string) => Promise<void>;
	move: (relativePaths: string[], destinationFolder: string) => Promise<void>;
	download: (relativePaths: string[]) => Promise<boolean>;
	delete: (relativePath: string) => Promise<void>;
	openRoot: () => Promise<void>;
	getRoot: () => Promise<string>;
}

export type { MemoryApi } from './memory_types';
