import type { MemoryConfig, MemoryEntry, MemoryStatus } from './memory_types';
import type { Bot, BotChange, BotInput } from './bot';
import type { SpeechSynthesisRequest, SpeechSynthesisResult } from './speech_types';
import type {
	RealtimeVoiceEvent,
	RealtimeVoiceSession,
	RealtimeVoiceSetup,
	RealtimeVoiceSetupRequest,
	RealtimeVoiceStartRequest,
} from './realtime_voice';
import type {
	SttModelSelection,
	SttRealtimeEvent,
	SttRealtimeSession,
	SttRealtimeStartRequest,
	SttSelectionMode,
	SttTranscriptionRequest,
	SttTranscriptionResult,
} from './stt_transcription';
import type { PublicProvider } from './provider_types';
import type { ProviderModel } from './model_types';
import type { EmbeddingRequest, EmbeddingResult } from './embedding_types';
import type { ImageRequest, ImageResult } from './image_types';
import type { SoundFile, SoundRequest, SoundResult } from './sound_types';
import type { VideoRequest, VideoResult } from './video_types';
import type { TextRequest } from './text_types';
import type {
	RecordConfig,
	Recording,
	RecorderCaptureResult,
	RecorderCaptureChunk,
	RecorderCommand,
} from './recorder_types';
import {
	BotChannels,
	MemoryChannels,
	AgentChannels,
	CodingChannels,
	AppChannels,
	RecorderChannels,
	TaskChannels,
	McpChannels,
	DriveChannels,
	SkillsChannels,
	PluginsChannels,
	ScriptsChannels,
	EventsChannels,
	ServicesChannels,
	LibraryChannels,
	StorageChannels,
	DatabaseChannels,
	EmbeddingChannels,
	ImageChannels,
	SoundChannels,
	ProviderChannels,
	SearchChannels,
	SpeechChannels,
	RealtimeVoiceChannels,
	SttChannels,
	TextChannels,
	VideoChannels,
	AppsChannels,
	DataChannels,
	WindowChannels,
	TerminalChannels,
	BrowserChannels,
	AuthChannels,
	CloudChannels,
	WorkspacesChannels,
} from './ipc_channels_definitions';

export interface CodingInvokeChannelMap {
	[CodingChannels.setApiKey]: {
		args: [key: string, runtime?: import('./coding_types').CoderHarness, provider?: string];
		result: void;
	};
	[CodingChannels.savedKeys]: { args: []; result: import('./coding_types').CodingAccount[] };
	[CodingChannels.listHarnesses]: {
		args: [versions?: boolean];
		result: import('./coding_types').CodingHarnessInfo[];
	};
	[CodingChannels.getSettings]: {
		args: [runtime?: import('./coding_types').CoderHarness];
		result: import('./coding_types').CodingSettings;
	};
	[CodingChannels.saveSettings]: {
		args: [settings: import('./coding_types').CodingSettings];
		result: import('./coding_types').CodingSettings;
	};
	[CodingChannels.listModels]: {
		args: [runtime?: import('./coding_types').CoderHarness, terminal?: boolean];
		result: import('./coding_types').CodingCatalog;
	};
	[CodingChannels.listCommands]: {
		args: [runtime?: import('./coding_types').CoderHarness];
		result: import('./coding_types').CodingCommand[];
	};
	[CodingChannels.connect]: {
		args: [runtime?: import('./coding_types').CoderHarness];
		result: import('./coding_types').CodingAuthStatus;
	};
	[CodingChannels.cancelLogin]: { args: []; result: boolean };
	[CodingChannels.answerLogin]: { args: [answer: string, provider?: string]; result: boolean };
	[CodingChannels.activity]: { args: []; result: import('./coding_types').CodingActivity };
	[CodingChannels.activityRespond]: { args: [requestId: string, approved: boolean]; result: boolean };
	[CodingChannels.activityStop]: { args: [sessionId: string]; result: boolean };
	[CodingChannels.activityResume]: { args: [sessionId: string]; result: boolean };
	[CodingChannels.activitySend]: { args: [sessionId: string, text: string]; result: boolean };
	[CodingChannels.activityDelete]: { args: [sessionId: string]; result: boolean };
	[CodingChannels.activityLog]: {
		args: [sessionId: string];
		result: import('./coding_types').CodingSessionSnapshot;
	};
	[CodingChannels.disconnect]: {
		args: [runtime?: import('./coding_types').CoderHarness, account?: string];
		result: void;
	};
}

export interface CodingEventChannelMap {
	[CodingChannels.authEvent]: { data: import('./coding_types').CodingAuthEvent };
	[CodingChannels.accountChanged]: { data: string };
	[CodingChannels.activityChanged]: { data: null };
}

export interface AgentInvokeChannelMap {
	[AgentChannels.getSpendReport]: {
		args: [];
		result: import('./agent_types').AgentSpendReport;
	};
	[AgentChannels.getSpendSummary]: {
		args: [];
		result: import('./agent_types').AgentSpendSummary;
	};
	[AgentChannels.getCredits]: { args: [sessionId: string]; result: number };
	[AgentChannels.getFolder]: { args: [sessionId: string]; result: string | undefined };
	[AgentChannels.openFolder]: { args: [sessionId: string]; result: void };
	[AgentChannels.getRepository]: { args: [sessionId: string]; result: import('./git').GitRepository | undefined };
	[AgentChannels.getPullRequest]: { args: [sessionId: string]; result: import('./git').GitPullRequest | undefined };
	[AgentChannels.switchBranch]: { args: [sessionId: string, branch: string]; result: void };
	[AgentChannels.stageFiles]: { args: [sessionId: string, staged: boolean, paths?: readonly string[]]; result: void };
	[AgentChannels.commitFiles]: { args: [sessionId: string, message: string]; result: void };
	[AgentChannels.fetchBranch]: { args: [sessionId: string]; result: void };
	[AgentChannels.pullBranch]: { args: [sessionId: string]; result: void };
	[AgentChannels.pushBranch]: { args: [sessionId: string]; result: void };
	[AgentChannels.startWorktree]: { args: [sessionId: string, branch: string]; result: { sessionId: string; botId?: string } };
	[AgentChannels.getRunInsights]: {
		args: [sessionId: string, run: string | number];
		result: import('./agent_types').AgentRunInsights | null;
	};
	[AgentChannels.send]: {
		args: [message: string, options?: import('./agent_types').AgentRunOptions];
		result: {
			text: string;
			finished?: Extract<import('./agent_types').AgentResponseEvent, { type: 'run_finished' }>;
		};
	};
	[AgentChannels.cancel]: { args: [runId: string]; result: boolean };
	[AgentChannels.followUp]: {
		args: [runId: string, followUp: import('./agent_types').AgentFollowUp];
		result: boolean;
	};
	[AgentChannels.cancelFollowUp]: { args: [runId: string, id: string]; result: boolean };
	[AgentChannels.respondToolPermission]: {
		args: [
			scope: import('./agent_types').AgentToolPermissionScope,
			decision: import('./agent_types').AgentToolPermissionDecision,
		];
		result: boolean;
	};
	[AgentChannels.respondUserInput]: {
		args: [
			scope: import('./agent_types').AgentUserInputScope,
			answers: import('./agent_types').AgentUserInputAnswer[],
		];
		result: boolean;
	};
	[AgentChannels.getContextWindow]: {
		args: [];
		result: { providerId: string; modelId: string; contextWindow?: number };
	};
	[AgentChannels.getPromptInputCapabilities]: {
		args: [model?: { providerId: string; modelId: string } | { harness: string }];
		result: import('./agent_types').AgentPromptInputCapabilities | null;
	};
	[AgentChannels.lastMessages]: {
		args: [sessionId: string];
		result: import('./agent_types').AgentHistoryMessage[];
	};
	[AgentChannels.compactSession]: {
		args: [sessionId: string];
		result: import('./agent_types').AgentCompactSessionResult;
	};
	[AgentChannels.editUserMessage]: {
		args: [sessionId: string, userOffsetFromEnd: number, content?: string];
		result: boolean;
	};
	[AgentChannels.rateMessage]: {
		args: [sessionId: string, runId: string, rating: 'good' | 'bad' | null];
		result: boolean;
	};
	[AgentChannels.clearMessages]: { args: [sessionId: string]; result: void };
	[AgentChannels.deleteSession]: { args: [sessionId: string]; result: void };
	[AgentChannels.getWorkspaceLocation]: { args: []; result: string };
	[AgentChannels.listWorkspaceFiles]: {
		args: [bot?: string];
		result: import('./agent_types').WorkspaceTreeEntry[];
	};
	[AgentChannels.readWorkspaceFile]: { args: [filePath: string, workspaceId?: string]; result: string };
	[AgentChannels.readPromptFile]: { args: [filePath: string]; result: Uint8Array };
	[AgentChannels.savePromptFile]: { args: [name: string, data: Uint8Array, sessionId: string]; result: string };
	[AgentChannels.dropPromptFile]: { args: [filePath: string]; result: void };
	[AgentChannels.readWorkspaceAsset]: {
		args: [filePath: string];
		result: import('./workspace').WorkspaceAsset;
	};
	[AgentChannels.writeWorkspaceFile]: {
		args: [filePath: string, content: string, workspaceId?: string];
		result: void;
	};
	[AgentChannels.writeWorkspaceMarkdown]: {
		args: [filePath: string, content: string];
		result: void;
	};
	[AgentChannels.importWorkspaceAsset]: {
		args: [documentPath: string, name: string, data: Uint8Array];
		result: string;
	};
	[AgentChannels.cleanWorkspaceAssets]: {
		args: [documentPath: string];
		result: number;
	};
	[AgentChannels.createWorkspaceFile]: {
		args: [parentPath: string, name: string];
		result: string;
	};
	[AgentChannels.duplicateWorkspaceFile]: {
		args: [filePath: string];
		result: string;
	};
	[AgentChannels.archiveWorkspaceEntry]: {
		args: [entryPath: string, action: 'compress' | 'extract' | 'export-downloads' | 'export-choose'];
		result: string;
	};
	[AgentChannels.createWorkspaceDirectory]: {
		args: [parentPath: string, name: string];
		result: string;
	};
	[AgentChannels.importWorkspaceEntries]: {
		args: [destinationDirectoryPath: string, sourcePaths?: string[]];
		result: string[];
	};
	[AgentChannels.transferWorkspaceEntry]: {
		args: [sourcePath: string, workspaceId: string, mode: 'move' | 'copy', collision?: 'keep' | 'replace'];
		result: 'done' | 'exists';
	};
	[AgentChannels.moveWorkspaceEntry]: {
		args: [sourcePath: string, destinationDirectoryPath: string];
		result: string;
	};
	[AgentChannels.renameWorkspaceEntry]: {
		args: [sourcePath: string, name: string];
		result: string;
	};
	[AgentChannels.revealWorkspaceEntry]: {
		args: [entryPath: string];
		result: void;
	};
	[AgentChannels.deleteWorkspaceFile]: {
		args: [filePath: string];
		result: void;
	};
	[AgentChannels.deleteWorkspaceDirectory]: {
		args: [directoryPath: string];
		result: void;
	};
	[AgentChannels.getProvider]: {
		args: [];
		result: import('./provider_types').PublicProvider | undefined;
	};
	[AgentChannels.setProvider]: {
		args: [provider: import('./provider_types').PublicProvider];
		result: boolean;
	};
	[AgentChannels.getModelId]: {
		args: [];
		result: string | undefined;
	};
	[AgentChannels.setModelId]: {
		args: [modelId: string];
		result: boolean;
	};
	[AgentChannels.getModelOptions]: { args: []; result: Record<string, unknown> };
	[AgentChannels.getModelScope]: { args: []; result: { overridden: boolean } };
	[AgentChannels.clearModel]: { args: []; result: void };
	[AgentChannels.setModelOptions]: {
		args: [options: Record<string, unknown>];
		result: Record<string, unknown>;
	};
	[AgentChannels.getRunBudget]: { args: []; result: import('./agent_types').AgentRunBudget };
	[AgentChannels.setRunBudget]: {
		args: [budget: import('./agent_types').AgentRunBudget];
		result: import('./agent_types').AgentRunBudget;
	};
	[AgentChannels.getCompactModel]: {
		args: [];
		result: import('./agent_types').AgentMediaModelSettings;
	};
	[AgentChannels.setCompactModel]: {
		args: [settings: import('./agent_types').AgentMediaModelSettings];
		result: import('./agent_types').AgentMediaModelSettings;
	};
	[AgentChannels.getSubagentModel]: {
		args: [];
		result: import('./agent_types').AgentMediaModelSettings;
	};
	[AgentChannels.setSubagentModel]: {
		args: [settings: import('./agent_types').AgentMediaModelSettings];
		result: import('./agent_types').AgentMediaModelSettings;
	};
	[AgentChannels.getToolModel]: {
		args: [
			kind: import('./agent_types').AgentToolModelKind,
			profileId?: import('./agent_tools').AgentToolProfileId,
		];
		result: import('./agent_types').AgentMediaModelSettings;
	};
	[AgentChannels.setToolModel]: {
		args: [
			kind: import('./agent_types').AgentToolModelKind,
			settings: import('./agent_types').AgentMediaModelSettings,
			profileId?: import('./agent_tools').AgentToolProfileId,
		];
		result: import('./agent_types').AgentMediaModelSettings;
	};
	[AgentChannels.getToolProfile]: {
		args: [profileId: import('./agent_tools').AgentToolProfileId];
		result: import('./agent_tools').AgentToolProfile;
	};
	[AgentChannels.setToolProfileTool]: {
		args: [
			profileId: import('./agent_tools').AgentToolProfileId,
			tool: import('./agent_tools').AgentToolReference,
			settings: import('./agent_tools').AgentToolConfiguration,
		];
		result: import('./agent_tools').AgentToolProfile;
	};
	[AgentChannels.policyGet]: {
		args: [];
		result: import('../main/agent/permissions/permissions_types').PermissionsView;
	};
	[AgentChannels.policySet]: {
		args: [permissions: import('../main/agent/permissions/permissions_types').PermissionsSchema];
		result: import('../main/agent/permissions/permissions_types').PermissionsView;
	};
	[AgentChannels.policyReset]: {
		args: [];
		result: import('../main/agent/permissions/permissions_types').PermissionsView;
	};
	[AgentChannels.policyGrants]: {
		args: [];
		result: Record<
			import('./agent_tools').AgentToolProfileId,
			import('./agent_tools').AgentToolGrant[]
		>;
	};
	[AgentChannels.policyRevoke]: {
		args: [profileId: import('./agent_tools').AgentToolProfileId];
		result: Record<
			import('./agent_tools').AgentToolProfileId,
			import('./agent_tools').AgentToolGrant[]
		>;
	};
	[AgentChannels.policyUses]: { args: []; result: import('./agent_tools').AgentToolUse[] };
	[AgentChannels.policyPickDirectory]: { args: []; result: string | undefined };
	[AgentChannels.policyNormalizeDirectory]: { args: [value: string]; result: string };
	[AgentChannels.ragIndex]: {
		args: [];
		result: import('../main/agent/knowledge/rag/types').RagIndexResult;
	};
	[AgentChannels.ragGetStatus]: { args: []; result: import('./rag_status').RagStatus };
	[AgentChannels.ragCancelIndex]: { args: []; result: void };
	[AgentChannels.ragGetConfiguration]: { args: []; result: import('./rag_types').RagConfiguration };
	[AgentChannels.ragSaveConfiguration]: {
		args: [configuration: import('./rag_types').RagConfiguration];
		result: import('./rag_types').RagConfiguration;
	};
	[AgentChannels.ragSearch]: {
		args: [query: string, topK?: number];
		result: import('../main/agent/knowledge/rag/types').RagMatch[];
	};
	[AgentChannels.ragPickFolder]: { args: []; result: string | undefined };
	[AgentChannels.openSessionFolder]: { args: [sessionId: string]; result: void };
}

export interface RecorderInvokeChannelMap {
	[RecorderChannels.microphone.start]: { args: [config: RecordConfig]; result: Recording };
	[RecorderChannels.microphone.stop]: { args: [id: string]; result: void };
	[RecorderChannels.microphone.cancel]: { args: [id: string]; result: void };
	[RecorderChannels.microphone.list]: { args: []; result: Recording[] };
	[RecorderChannels.microphone.complete]: { args: [result: RecorderCaptureResult]; result: void };
	[RecorderChannels.microphone.chunk]: { args: [chunk: RecorderCaptureChunk]; result: void };
	[RecorderChannels.camera.start]: { args: [config: RecordConfig]; result: Recording };
	[RecorderChannels.camera.stop]: { args: [id: string]; result: void };
	[RecorderChannels.camera.cancel]: { args: [id: string]; result: void };
	[RecorderChannels.camera.list]: { args: []; result: Recording[] };
	[RecorderChannels.camera.complete]: { args: [result: RecorderCaptureResult]; result: void };
	[RecorderChannels.camera.chunk]: { args: [chunk: RecorderCaptureChunk]; result: void };
	[RecorderChannels.screen.start]: { args: [config: RecordConfig]; result: Recording };
	[RecorderChannels.screen.stop]: { args: [id: string]; result: void };
	[RecorderChannels.screen.cancel]: { args: [id: string]; result: void };
	[RecorderChannels.screen.list]: { args: []; result: Recording[] };
	[RecorderChannels.screen.complete]: { args: [result: RecorderCaptureResult]; result: void };
	[RecorderChannels.screen.chunk]: { args: [chunk: RecorderCaptureChunk]; result: void };
}

export interface RecorderEventChannelMap {
	[RecorderChannels.microphone.command]: { data: RecorderCommand };
	[RecorderChannels.microphone.event]: { data: Recording };
	[RecorderChannels.camera.command]: { data: RecorderCommand };
	[RecorderChannels.camera.event]: { data: Recording };
	[RecorderChannels.screen.command]: { data: RecorderCommand };
	[RecorderChannels.screen.event]: { data: Recording };
}

export interface TaskInvokeChannelMap {
	[TaskChannels.list]: { args: []; result: import('../main/tasks').TaskSchedule[] };
	[TaskChannels.status]: { args: []; result: import('../main/tasks').TaskStatus[] };
	[TaskChannels.create]: {
		args: [request: import('../main/tasks').TaskScheduleCreateRequest];
		result: import('../main/tasks').TaskSchedule;
	};
	[TaskChannels.update]: {
		args: [scheduleId: string, request: import('../main/tasks').TaskScheduleUpdateRequest];
		result: import('../main/tasks').TaskSchedule;
	};
	[TaskChannels.history]: {
		args: [scheduleId: string];
		result: import('./agent_types').AgentSessionSummary[];
	};
	[TaskChannels.inbox]: { args: []; result: import('../main/tasks').TaskReport[] };
	[TaskChannels.markRead]: {
		args: [scheduleId: string, at?: string];
		result: import('../main/tasks').TaskSchedule;
	};
	[TaskChannels.acceptProposal]: {
		args: [scheduleId: string, proposalId: string, reviewed: string];
		result: import('../main/tasks').TaskProposal;
	};
	[TaskChannels.discardProposal]: {
		args: [scheduleId: string, proposalId: string];
		result: import('../main/tasks').TaskProposal;
	};
	[TaskChannels.inspectProposal]: {
		args: [scheduleId: string, proposalId: string, file: string];
		result: string;
	};
	[TaskChannels.runNow]: {
		args: [scheduleId: string];
		result: import('../main/tasks').TaskScheduledTask;
	};
	[TaskChannels.stop]: { args: [scheduleId: string]; result: void };
	[TaskChannels.delete]: { args: [scheduleId: string]; result: void };
	[TaskChannels.approve]: {
		args: [scheduleId: string, seen: string];
		result: import('../main/tasks').TaskSchedule;
	};
	[TaskChannels.getRuntime]: {
		args: [];
		result: import('../main/tasks').TaskRuntime | undefined;
	};
	[TaskChannels.setRuntime]: {
		args: [providerId: string, modelId: string, options?: Record<string, unknown>];
		result: import('../main/tasks').TaskRuntime;
	};
	[TaskChannels.webhookGenerate]: {
		args: [scheduleId: string];
		result: { token: string; port?: number };
	};
	[TaskChannels.webhookRemove]: { args: [scheduleId: string]; result: void };
	[TaskChannels.webhookPort]: { args: []; result: number | undefined };
	[TaskChannels.webhookRead]: { args: [scheduleId: string]; result: { port: number; token: string } };
}

export interface SkillsInvokeChannelMap {
	[SkillsChannels.list]: { args: []; result: import('./skills_types').SkillInfo[] };
	[SkillsChannels.load]: {
		args: [name: string];
		result: import('./skills_types').SkillLoadResult | undefined;
	};
	[SkillsChannels.import]: {
		args: [];
		result: import('./skills_types').SkillImportResult | undefined;
	};
	[SkillsChannels.download]: {
		args: [name: string];
		result: import('./skills_types').SkillDownloadResult | undefined;
	};
	[SkillsChannels.delete]: {
		args: [name: string];
		result: import('./skills_types').SkillDeleteResult;
	};
	[SkillsChannels.openRoot]: { args: []; result: void };
	[SkillsChannels.getRoot]: { args: []; result: string };
	[SkillsChannels.sources]: { args: []; result: import('./skills_types').SkillSourceInfo[] };
	[SkillsChannels.setSourceEnabled]: { args: [id: string, enabled: boolean]; result: void };
	[SkillsChannels.addSource]: { args: []; result: string | undefined };
	[SkillsChannels.removeSource]: { args: [id: string]; result: void };
}

export interface LibraryInvokeChannelMap {
	[LibraryChannels.list]: { args: []; result: import('./library_types').LibraryFile[] };
	[LibraryChannels.add]: {
		args: [paths: string[], destinationFolder?: string];
		result: import('./library_types').LibraryFile[];
	};
	[LibraryChannels.select]: {
		args: [destinationFolder?: string];
		result: import('./library_types').LibraryFile[] | undefined;
	};
	[LibraryChannels.createFolder]: { args: [name: string, parent?: string]; result: void };
	[LibraryChannels.move]: {
		args: [relativePaths: string[], destinationFolder: string];
		result: void;
	};
	[LibraryChannels.download]: { args: [relativePaths: string[]]; result: boolean };
	[LibraryChannels.delete]: { args: [relativePath: string]; result: void };
	[LibraryChannels.openRoot]: { args: []; result: void };
	[LibraryChannels.getRoot]: { args: []; result: string };
}

export interface PluginsInvokeChannelMap {
	[PluginsChannels.list]: { args: []; result: import('./plugin_types').PluginInfo[] };
	[PluginsChannels.installUrl]: {
		args: [url: string];
		result: import('./plugin_types').PluginInfo;
	};
	[PluginsChannels.available]: {
		args: [];
		result: import('./plugin_types').AvailablePlugin[];
	};
	[PluginsChannels.installCatalog]: {
		args: [id: string];
		result: import('./plugin_types').PluginInfo;
	};
	[PluginsChannels.cancelInstall]: { args: [id: string]; result: void };
	[PluginsChannels.remove]: { args: [id: string]; result: void };
	[PluginsChannels.open]: { args: [id: string]; result: void };
	[PluginsChannels.setEnabled]: { args: [id: string, enabled: boolean]; result: void };
	[PluginsChannels.getSettings]: { args: [id: string]; result: Record<string, string> };
	[PluginsChannels.saveSettings]: {
		args: [id: string, key: string, value: string | null];
		result: void;
	};
}

export interface ScriptsInvokeChannelMap {
	[ScriptsChannels.list]: { args: []; result: import('./plugin_types').PluginScriptInfo[] };
	[ScriptsChannels.render]: {
		args: [name: string, input: unknown, theme: 'light' | 'dark'];
		result: string;
	};
	[ScriptsChannels.frame]: {
		args: [html: string];
		result: string;
	};
	[ScriptsChannels.getSettings]: { args: [name: string]; result: Record<string, string> };
	[ScriptsChannels.saveSettings]: {
		args: [name: string, values: Record<string, string>];
		result: void;
	};
	[ScriptsChannels.runs]: { args: []; result: import('./run_types').ScriptRun[] };
	[ScriptsChannels.runLog]: { args: [id: string]; result: string };
	[ScriptsChannels.stopRun]: { args: [id: string]; result: boolean };
}

export interface ScriptsEventChannelMap {
	[ScriptsChannels.runsChanged]: { data: null };
}

export interface EventsInvokeChannelMap {
	[EventsChannels.board]: { args: []; result: import('./event_types').BoardEntry[] };
}

export interface EventsEventChannelMap {
	[EventsChannels.changed]: { data: null };
}

export interface ServicesInvokeChannelMap {
	[ServicesChannels.list]: { args: []; result: import('./provider_types').CatalogWebSearch[] };
}

export interface McpInvokeChannelMap {
	[McpChannels.list]: { args: []; result: import('./mcp_types').McpSettings };
	[McpChannels.get]: { args: [id: string]; result: import('./mcp_types').McpSettings };
	[McpChannels.save]: {
		args: [input: import('./mcp_types').McpSettings];
		result: import('./mcp_types').McpSettings;
	};
	[McpChannels.upsert]: {
		args: [id: string, input: import('./mcp_types').McpData];
		result: import('./mcp_types').McpSettings;
	};
	[McpChannels.registry]: { args: []; result: import('./mcp_types').McpRegistry };
	[McpChannels.importLocal]: {
		args: [];
		result: import('./mcp_types').McpLocalImportResult | undefined;
	};
	[McpChannels.configureLocal]: {
		args: [id: string, input: import('./mcp_types').McpStdioData];
		result: import('./mcp_types').McpServerInfo;
	};
	[McpChannels.getRoot]: { args: []; result: string };
	[McpChannels.openRoot]: { args: []; result: void };
	[McpChannels.test]: {
		args: [id: string];
		result: import('./mcp_types').McpTestResult;
	};
	[McpChannels.catalog]: {
		args: [id: string];
		result: import('./mcp_types').McpTestResult | undefined;
	};
	[McpChannels.setToolPermission]: {
		args: [id: string, toolName: string, permission: import('./agent_tools').AgentToolPermission];
		result: void;
	};
	[McpChannels.oauthStatus]: { args: [id: string]; result: boolean };
	[McpChannels.oauthStart]: {
		args: [id: string, force?: boolean];
		result: import('./mcp_types').McpOAuthStart;
	};
}

export interface DriveInvokeChannelMap {
	[DriveChannels.status]: { args: []; result: boolean };
	[DriveChannels.list]: {
		args: [query?: string, meetOnly?: boolean];
		result: import('./drive_types').DriveFile[];
	};
	[DriveChannels.read]: {
		args: [id: string];
		result: { file: import('./drive_types').DriveFile; content: string };
	};
	[DriveChannels.create]: {
		args: [input: import('./drive_types').DriveCreateInput];
		result: import('./drive_types').DriveFile;
	};
	[DriveChannels.update]: {
		args: [id: string, input: import('./drive_types').DriveUpdateInput];
		result: import('./drive_types').DriveFile;
	};
	[DriveChannels.trash]: { args: [id: string]; result: void };
	[DriveChannels.download]: { args: [id: string]; result: string };
	[DriveChannels.chooseFolder]: { args: []; result: string | undefined };
	[DriveChannels.sync]: {
		args: [folderPath: string];
		result: import('./drive_types').DriveSyncResult;
	};
}

export interface AgentEventChannelMap {
	[AgentChannels.response]: { data: import('./agent_types').AgentResponseEvent };
	[AgentChannels.workspaceChanged]: { data: import('./agent_types').WorkspaceChangeEvent };
	[AgentChannels.openSession]: { data: { sessionId: string; workspaceId: string } };
	[AgentChannels.sessionsChanged]: { data: void };
	[AgentChannels.runStarted]: { data: { sessionId: string; workspaceId: string } };
}

export interface AppInvokeChannelMap {
	[AppChannels.openAppDataFolder]: {
		args: [];
		result: void;
	};
	[AppChannels.openDataFolder]: {
		args: [];
		result: void;
	};
	[AppChannels.getActivity]: {
		args: [];
		result: import('./app_types').ActivityDay[];
	};
	[AppChannels.openProvidersFolder]: {
		args: [];
		result: void;
	};
	[AppChannels.openExternalUrl]: {
		args: [url: string];
		result: void;
	};
	[AppChannels.unfurlUrl]: {
		args: [url: string];
		result: import('./app_types').UrlMetadata;
	};
	[AppChannels.setTrayEnabled]: {
		args: [enabled: boolean];
		result: void;
	};
	[AppChannels.getTrayEnabled]: {
		args: [];
		result: boolean;
	};
	[AppChannels.getPrivacy]: { args: []; result: import('./privacy').PrivacyState };
	[AppChannels.messagingStatus]: { args: []; result: import('./messaging').MessagingStatus };
	[AppChannels.messagingSet]: { args: [enabled: boolean]; result: import('./messaging').MessagingStatus };
	[AppChannels.channelsState]: { args: []; result: import('./channel').ChannelsState };
	[AppChannels.channelsEnable]: { args: [id: string, enabled: boolean]; result: import('./channel').ChannelsState };
	[AppChannels.channelsCode]: { args: [id: string]; result: string };
	[AppChannels.channelsUnlink]: { args: [id: string, sender: string]; result: import('./channel').ChannelsState };
	[AppChannels.channelsAdd]: { args: [plugin: string]; result: import('./channel').ChannelsState };
	[AppChannels.channelsRemove]: { args: [id: string]; result: import('./channel').ChannelsState };
	[AppChannels.channelsPicks]: { args: [id: string, picks: import('./channel').ChannelPicks]; result: import('./channel').ChannelsState };
	[AppChannels.channelsBot]: { args: [id: string, bot: string | null]; result: import('./channel').ChannelsState };
	[AppChannels.setPrivacy]: { args: [enabled: boolean]; result: import('./privacy').PrivacyState };
	[AppChannels.restart]: { args: []; result: void };
	[AppChannels.getVault]: { args: []; result: import('./vault').VaultState };
	[AppChannels.setVault]: { args: [enabled: boolean]; result: import('./vault').VaultState };
	[AppChannels.getAvailableUpdate]: {
		args: [];
		result: string | null;
	};
	[AppChannels.installUpdate]: {
		args: [];
		result: void;
	};
	[AppChannels.getLaunchState]: {
		args: [];
		result: import('./app_types').AppLaunchState;
	};
	[AppChannels.getLock]: { args: []; result: import('./lock').LockState };
	[AppChannels.remoteImage]: { args: [url: string]; result: string };
	[AppChannels.getSites]: { args: []; result: import('./sites').CommandSites };
	[AppChannels.setSites]: {
		args: [sites: import('./sites').CommandSites];
		result: import('./sites').CommandSites;
	};
	[AppChannels.getMask]: { args: []; result: import('./mask').MaskSettings };
	[AppChannels.setMask]: {
		args: [settings: import('./mask').MaskSettings];
		result: import('./mask').MaskSettings;
	};
	[AppChannels.getKeepLess]: { args: []; result: boolean };
	[AppChannels.setKeepLess]: { args: [enabled: boolean]; result: boolean };
	[AppChannels.getPriceOverride]: {
		args: [providerId: string, modelId: string];
		result: import('./model_types').ModelPriceOverride | null;
	};
	[AppChannels.setPriceOverride]: {
		args: [
			providerId: string,
			modelId: string,
			override: Omit<import('./model_types').ModelPriceOverride, 'date'> | null,
		];
		result: import('./model_types').ModelPriceOverride | null;
	};
	[AppChannels.hidden]: { args: [text: string]; result: import('./mask').HiddenValue[] };
	[AppChannels.setLock]: {
		args: [update: import('./lock').LockUpdate];
		result: import('./lock').LockState;
	};
	[AppChannels.unlock]: { args: [passphrase: string]; result: import('./lock').LockState };
	[AppChannels.unlockWithTouchId]: { args: []; result: import('./lock').LockState };
	[AppChannels.resetLock]: { args: []; result: import('./lock').LockState };
	[AppChannels.lockNow]: { args: []; result: import('./lock').LockState };
	[AppChannels.setLanguage]: {
		args: [language: import('./app_types').AppLanguage];
		result: void;
	};
	[AppChannels.setSoundFeedbackEnabled]: {
		args: [enabled: boolean];
		result: void;
	};
	[AppChannels.getSoundFeedbackEnabled]: {
		args: [];
		result: boolean;
	};
	[AppChannels.notify]: {
		args: [body: string];
		result: void;
	};
	[AppChannels.setNotificationsEnabled]: {
		args: [enabled: boolean];
		result: void;
	};
	[AppChannels.getNotificationsEnabled]: {
		args: [];
		result: boolean;
	};
	[AppChannels.setChatFullWidth]: {
		args: [enabled: boolean];
		result: void;
	};
	[AppChannels.getChatFullWidth]: {
		args: [];
		result: boolean;
	};
	[AppChannels.setChatOutline]: {
		args: [enabled: boolean];
		result: void;
	};
	[AppChannels.getChatOutline]: {
		args: [];
		result: boolean;
	};
	[AppChannels.setAnonymousMode]: {
		args: [sessionId: string, enabled: boolean];
		result: void;
	};
	[AppChannels.getAnonymousMode]: {
		args: [sessionId: string];
		result: boolean;
	};
	[AppChannels.setUpdateChannel]: {
		args: [channel: import('./app_types').UpdateChannel];
		result: void;
	};
	[AppChannels.getUpdateChannel]: {
		args: [];
		result: import('./app_types').UpdateChannel;
	};
	[AppChannels.setChatTextSize]: {
		args: [size: import('./app_types').ChatTextSize];
		result: void;
	};
	[AppChannels.getChatTextSize]: {
		args: [];
		result: import('./app_types').ChatTextSize;
	};
	[AppChannels.setFont]: {
		args: [font: import('./app_types').AppFont];
		result: void;
	};
	[AppChannels.getFont]: {
		args: [];
		result: import('./app_types').AppFont;
	};
	[AppChannels.setIconStroke]: {
		args: [stroke: number];
		result: void;
	};
	[AppChannels.getIconStroke]: {
		args: [];
		result: number;
	};
	[AppChannels.setZoomFactor]: {
		args: [factor: import('./app_types').ZoomFactor];
		result: void;
	};
	[AppChannels.getZoomFactor]: {
		args: [];
		result: import('./app_types').ZoomFactor;
	};
	[AppChannels.getWorkspaceImageModel]: { args: []; result: { providerId: string; modelId: string } };
	[AppChannels.setWorkspaceImageModel]: { args: [model: { providerId: string; modelId: string }]; result: void };
	[AppChannels.getWorkspaceVoiceModel]: { args: []; result: { providerId: string; modelId: string } };
	[AppChannels.setWorkspaceVoiceModel]: { args: [model: { providerId: string; modelId: string }]; result: void };
	[AppChannels.getWorkspaceModelOptions]: { args: []; result: Record<string, Record<string, string>> };
	[AppChannels.setWorkspaceModelOption]: { args: [option: { key: string; name: string; value: string }]; result: void };
	[AppChannels.getWorkspaceModel]: { args: []; result: { providerId: string; modelId: string } };
	[AppChannels.setWorkspaceModel]: { args: [model: { providerId: string; modelId: string }]; result: void };
	[AppChannels.setWorkspaceWideContent]: {
		args: [enabled: boolean];
		result: void;
	};
	[AppChannels.getSidebarTranslucency]: { args: []; result: boolean };
	[AppChannels.setSidebarTranslucency]: {
		args: [enabled: boolean];
		result: void;
	};
	[AppChannels.exportDocument]: {
		args: [name: string, format: 'md' | 'html' | 'pdf' | 'csv', content: string];
		result: boolean;
	};
	[AppChannels.getWorkspaceWideContent]: {
		args: [];
		result: boolean;
	};
	[AppChannels.setWorkspaceReader]: {
		args: [reader: import('./app_types').WorkspaceReader];
		result: void;
	};
	[AppChannels.getWorkspaceReader]: {
		args: [];
		result: import('./app_types').WorkspaceReader;
	};
	[AppChannels.getLanguage]: {
		args: [];
		result: import('./app_types').AppLanguage;
	};
	[AppChannels.setTheme]: {
		args: [theme: import('./app_types').AppTheme];
		result: void;
	};
	[AppChannels.getTheme]: {
		args: [];
		result: import('./app_types').AppTheme;
	};
	[AppChannels.themes]: { args: []; result: import('./plugin_types').PluginTheme[] };
	[AppChannels.getSelectedTheme]: { args: []; result: import('./plugin_types').ThemeSelection | null };
	[AppChannels.setSelectedTheme]: { args: [selection: import('./plugin_types').ThemeSelection | null]; result: void };
	[AppChannels.getThemeData]: {
		args: [];
		result: import('./app_types').AppThemeData;
	};
	[AppChannels.getSandboxStatus]: {
		args: [];
		result: import('./sandbox').SandboxStatus;
	};
	[AppChannels.setupSandbox]: {
		args: [];
		result: import('./sandbox').SandboxStatus;
	};
	[AppChannels.getMicrophoneInputId]: {
		args: [];
		result: string;
	};
	[AppChannels.setMicrophoneInputId]: {
		args: [inputId: string];
		result: void;
	};
	[AppChannels.getMicrophonePermission]: {
		args: [];
		result: import('./app_types').MicrophonePermissionSettings;
	};
	[AppChannels.requestMicrophonePermission]: {
		args: [];
		result: import('./app_types').MicrophonePermissionSettings;
	};
	[AppChannels.openSystemPreference]: {
		args: [pane: import('./app_types').SystemPreferencePaneId];
		result: void;
	};
	[AppChannels.getCameraPermission]: {
		args: [];
		result: import('./app_types').CameraPermissionSettings;
	};
	[AppChannels.requestCameraPermission]: {
		args: [];
		result: import('./app_types').CameraPermissionSettings;
	};
	[AppChannels.getScreenCapturePermission]: {
		args: [];
		result: import('./app_types').ScreenCapturePermissionSettings;
	};
	[AppChannels.requestScreenCapturePermission]: {
		args: [];
		result: import('./app_types').ScreenCapturePermissionSettings;
	};
	[AppChannels.requestNotificationPermission]: { args: []; result: 'unknown' };
	[AppChannels.requestLocalNetworkPermission]: { args: []; result: 'unknown' };
	[AppChannels.models]: {
		args: [];
		result: import('./model_types').CatalogModel[];
	};
	[AppChannels.vectorDatabases]: {
		args: [];
		result: import('./provider_types').CatalogService[];
	};
	[AppChannels.storages]: {
		args: [];
		result: import('./provider_types').CatalogStorage[];
	};
	[AppChannels.mcps]: {
		args: [];
		result: import('./provider_types').CatalogService[];
	};
	[AppChannels.openVideo]: {
		args: [path: string];
		result: void;
	};
	[AppChannels.showImageContextMenu]: {
		args: [path: string];
		result: void;
	};
	[AppChannels.showVideoContextMenu]: {
		args: [path: string];
		result: void;
	};
	[AppChannels.showAudioContextMenu]: {
		args: [path: string];
		result: void;
	};
	[AppChannels.uploadProvider]: {
		args: [];
		result: string | null;
	};
	[AppChannels.getAppStoreValue]: {
		args: [key: string];
		result: import('./app_store_types').AppStoreValue | undefined;
	};
	[AppChannels.setAppStoreValue]: {
		args: [key: string, value: import('./app_store_types').AppStoreValue];
		result: void;
	};
	[AppChannels.deleteAppStoreValue]: {
		args: [key: string];
		result: void;
	};
	[AppChannels.readAppStoreFile]: {
		args: [path: string];
		result: Uint8Array;
	};
	[AppChannels.writeAppStoreFile]: {
		args: [path: string, data: Uint8Array];
		result: void;
	};
	[AppChannels.deleteAppStoreFile]: {
		args: [path: string];
		result: void;
	};
}

export interface ProviderInvokeChannelMap {
	[ProviderChannels.get]: {
		args: [
			id: string,
			kind: Exclude<import('./provider_types').ProviderCredentialKind, 'search_engines'>,
		];
		result: import('./provider_types').SavedProvider | undefined;
	};
	[ProviderChannels.set]: {
		args: [input: import('./provider_types').ProviderCredentialSaveInput];
		result: import('./provider_types').SavedProvider | undefined;
	};
	[ProviderChannels.remove]: {
		args: [
			id: string,
			kind: Exclude<import('./provider_types').ProviderCredentialKind, 'search_engines'>,
		];
		result: void;
	};
	[ProviderChannels.list]: {
		args: [kind?: Exclude<import('./provider_types').ProviderCredentialKind, 'search_engines'>];
		result: import('./provider_types').SavedProvider[];
	};
	[ProviderChannels.listCustomModels]: {
		args: [input: import('./provider_types').CustomModelsInput];
		result: string[];
	};
	[ProviderChannels.listModels]: {
		args: [providerId: string, refresh?: boolean];
		result: ProviderModel[];
	};
	[ProviderChannels.listModelProviders]: {
		args: [];
		result: import('./provider_types').PublicProvider[];
	};
	[ProviderChannels.listEnabledPlugins]: {
		args: [];
		result: import('./provider_types').EnabledPluginProviders;
	};
	[ProviderChannels.setPluginEnabled]: {
		args: [kind: import('./provider_types').PluginProviderKind, id: string, enabled: boolean];
		result: import('./provider_types').EnabledPluginProviders;
	};
	[ProviderChannels.login]: {
		args: [id: string];
		result: import('./provider_types').SavedProvider;
	};
}

export type ProviderStoreInvokeChannelMap = ProviderInvokeChannelMap;

export interface SearchInvokeChannelMap {
	[SearchChannels.getSettings]: {
		args: [];
		result: import('./search_types').SearchSettings;
	};
	[SearchChannels.listProviders]: {
		args: [];
		result: import('./provider_types').SavedProvider[];
	};
	[SearchChannels.saveEngine]: {
		args: [
			engineId: import('./search_types').SearchEngineId,
			input: import('./search_types').SearchEngineInput,
		];
		result: import('./search_types').SearchSettings;
	};
	[SearchChannels.removeEngine]: {
		args: [engineId: import('./search_types').SearchEngineId];
		result: import('./search_types').SearchSettings;
	};
}

export interface DataInvokeChannelMap {
	[DataChannels.listScopes]: {
		args: [];
		result: import('./data_types').DataScope[];
	};
	[DataChannels.getStorageUsage]: {
		args: [];
		result: import('./data_types').StorageUsage;
	};
	[DataChannels.export]: {
		args: [scope: import('./data_types').DataScope];
		result: import('./data_types').DataExportResult | undefined;
	};
	[DataChannels.exportAll]: {
		args: [];
		result: import('./data_types').DataExportResult | undefined;
	};
	[DataChannels.previewPurge]: {
		args: [scope: import('./data_types').DataScope];
		result: import('./data_types').DataPurgePreview;
	};
	[DataChannels.purge]: {
		args: [scope: import('./data_types').DataScope, confirmationId: string];
		result: import('./data_types').DataPurgeResult | undefined;
	};
	[DataChannels.getChatRetention]: {
		args: [];
		result: number;
	};
	[DataChannels.setChatRetention]: {
		args: [days: number];
		result: number;
	};
}

export interface StorageInvokeChannelMap {
	[StorageChannels.listProviders]: {
		args: [];
		result: import('./storage_types').StorageProvider[];
	};
	[StorageChannels.saveProvider]: {
		args: [input: import('./storage_types').StorageProviderInput];
		result: import('./storage_types').StorageProvider;
	};
	[StorageChannels.removeProvider]: {
		args: [id: string];
		result: boolean;
	};
	[StorageChannels.getNextRun]: {
		args: [];
		result: string | undefined;
	};
	[StorageChannels.getSettings]: {
		args: [];
		result: import('./storage_types').StorageSyncSettings;
	};
	[StorageChannels.saveSettings]: {
		args: [settings: import('./storage_types').StorageSyncSettings];
		result: import('./storage_types').StorageSyncSettings;
	};
	[StorageChannels.syncFolders]: {
		args: [];
		result: import('./storage_types').StorageSyncFolder[];
	};
	[StorageChannels.pickFolders]: {
		args: [];
		result: string[];
	};
	[StorageChannels.sharedRoots]: {
		args: [];
		result: { path: string; prefix: string }[];
	};
	[StorageChannels.adoptRoot]: {
		args: [folder: string];
		result: void;
	};
	[StorageChannels.getOperationStatus]: {
		args: [];
		result: import('./storage_types').StorageOperationStatus | undefined;
	};
	[StorageChannels.backup]: {
		args: [];
		result: import('./storage_types').StorageOperationStatus;
	};
	[StorageChannels.stop]: {
		args: [];
		result: void;
	};
	[StorageChannels.restore]: {
		args: [];
		result: import('./storage_types').StorageOperationStatus;
	};
}

export interface DatabaseInvokeChannelMap {
	[DatabaseChannels.list]: {
		args: [];
		result: import('./database_types').VectorDatabaseService[];
	};
	[DatabaseChannels.getConfiguration]: {
		args: [];
		result: import('./database_types').DatabaseConfiguration;
	};
	[DatabaseChannels.saveConfiguration]: {
		args: [configuration: import('./database_types').DatabaseConfiguration];
		result: import('./database_types').DatabaseConfiguration;
	};
	[DatabaseChannels.hasKey]: {
		args: [script: string];
		result: string;
	};
	[DatabaseChannels.saveKey]: {
		args: [script: string, apiKey: string];
		result: void;
	};
}

export interface EmbeddingInvokeChannelMap {
	[EmbeddingChannels.createEmbedding]: {
		args: [request: EmbeddingRequest];
		result: EmbeddingResult;
	};
	[EmbeddingChannels.getProviderId]: {
		args: [];
		result: string | undefined;
	};
	[EmbeddingChannels.setProviderId]: {
		args: [providerId: string];
		result: void;
	};
	[EmbeddingChannels.getModelId]: {
		args: [];
		result: string | undefined;
	};
	[EmbeddingChannels.setModelId]: {
		args: [modelId: string];
		result: void;
	};
}

export interface ImageInvokeChannelMap {
	[ImageChannels.createImage]: {
		args: [request: ImageRequest];
		result: ImageResult;
	};
	[ImageChannels.getProviderId]: {
		args: [];
		result: string | undefined;
	};
	[ImageChannels.setProviderId]: {
		args: [providerId: string];
		result: void;
	};
	[ImageChannels.getModelId]: {
		args: [];
		result: string | undefined;
	};
	[ImageChannels.setModelId]: {
		args: [modelId: string];
		result: void;
	};
	[ImageChannels.getOptions]: { args: []; result: Record<string, unknown> };
	[ImageChannels.setOptions]: {
		args: [options: Record<string, unknown>];
		result: Record<string, unknown>;
	};
}

export interface SoundInvokeChannelMap {
	[SoundChannels.createSound]: {
		args: [request: SoundRequest];
		result: SoundResult;
	};
	[SoundChannels.listSounds]: {
		args: [];
		result: SoundFile[];
	};
	[SoundChannels.getProviderId]: {
		args: [];
		result: string | undefined;
	};
	[SoundChannels.setProviderId]: {
		args: [providerId: string];
		result: void;
	};
	[SoundChannels.getModelId]: {
		args: [];
		result: string | undefined;
	};
	[SoundChannels.setModelId]: {
		args: [modelId: string];
		result: void;
	};
	[SoundChannels.getOptions]: { args: []; result: Record<string, unknown> };
	[SoundChannels.setOptions]: {
		args: [options: Record<string, unknown>];
		result: Record<string, unknown>;
	};
}

export interface VideoInvokeChannelMap {
	[VideoChannels.createVideo]: {
		args: [request: VideoRequest];
		result: VideoResult;
	};
	[VideoChannels.getProviderId]: {
		args: [];
		result: string | undefined;
	};
	[VideoChannels.setProviderId]: {
		args: [providerId: string];
		result: void;
	};
	[VideoChannels.getModelId]: {
		args: [];
		result: string | undefined;
	};
	[VideoChannels.setModelId]: {
		args: [modelId: string];
		result: void;
	};
	[VideoChannels.getOptions]: { args: []; result: Record<string, unknown> };
	[VideoChannels.setOptions]: {
		args: [options: Record<string, unknown>];
		result: Record<string, unknown>;
	};
}

export interface TextInvokeChannelMap {
	[TextChannels.streamText]: { args: [id: string, request: TextRequest]; result: { stopReason?: string } };
	[TextChannels.cancelStream]: { args: [id: string]; result: void };
	[TextChannels.generateText]: {
		args: [request: TextRequest];
		result: string;
	};
	[TextChannels.getProviderId]: {
		args: [];
		result: string | undefined;
	};
	[TextChannels.setProviderId]: {
		args: [providerId: string];
		result: void;
	};
	[TextChannels.getModelId]: {
		args: [];
		result: string | undefined;
	};
	[TextChannels.setModelId]: {
		args: [modelId: string];
		result: void;
	};
}

export interface SpeechInvokeChannelMap {
	[SpeechChannels.synthesize]: {
		args: [request: SpeechSynthesisRequest];
		result: SpeechSynthesisResult;
	};
	[SpeechChannels.createVoice]: {
		args: [request: SpeechSynthesisRequest];
		result: SpeechSynthesisResult & { path: string };
	};
	[SpeechChannels.getProviderId]: {
		args: [];
		result: string | undefined;
	};
	[SpeechChannels.getOptions]: { args: []; result: Record<string, unknown> };
	[SpeechChannels.setOptions]: {
		args: [options: Record<string, unknown>];
		result: Record<string, unknown>;
	};
	[SpeechChannels.setProviderId]: {
		args: [providerId: string];
		result: void;
	};
	[SpeechChannels.getModelId]: {
		args: [];
		result: string | undefined;
	};
	[SpeechChannels.setModelId]: {
		args: [modelId: string];
		result: void;
	};
}

export interface SttInvokeChannelMap {
	[SttChannels.transcribe]: {
		args: [request: SttTranscriptionRequest];
		result: SttTranscriptionResult;
	};
	[SttChannels.startRealtime]: {
		args: [request: SttRealtimeStartRequest | undefined];
		result: SttRealtimeSession;
	};
	[SttChannels.appendRealtimeAudio]: {
		args: [sessionId: string, audio: string];
		result: void;
	};
	[SttChannels.finishRealtime]: {
		args: [sessionId: string];
		result: void;
	};
	[SttChannels.cancelRealtime]: {
		args: [sessionId: string];
		result: void;
	};
	[SttChannels.getSelection]: {
		args: [mode?: SttSelectionMode];
		result: SttModelSelection | undefined;
	};
	[SttChannels.listProviders]: {
		args: [];
		result: PublicProvider[];
	};
	[SttChannels.listModels]: {
		args: [providerId: string];
		result: ProviderModel[];
	};
	[SttChannels.saveSelection]: {
		args: [providerId: string, modelId: string, mode?: SttSelectionMode];
		result: boolean;
	};
	[SttChannels.getProviderId]: {
		args: [];
		result: string | undefined;
	};
	[SttChannels.setProviderId]: {
		args: [providerId: string];
		result: void;
	};
	[SttChannels.getModelId]: {
		args: [];
		result: string | undefined;
	};
	[SttChannels.setModelId]: {
		args: [modelId: string];
		result: void;
	};
}

export interface RealtimeVoiceInvokeChannelMap {
	[RealtimeVoiceChannels.getSetup]: { args: []; result: RealtimeVoiceSetup };
	[RealtimeVoiceChannels.setSetup]: {
		args: [request: RealtimeVoiceSetupRequest];
		result: RealtimeVoiceSetup;
	};
	[RealtimeVoiceChannels.startSession]: {
		args: [request: RealtimeVoiceStartRequest];
		result: RealtimeVoiceSession;
	};
	[RealtimeVoiceChannels.appendAudio]: {
		args: [sessionId: string, audio: string];
		result: void;
	};
	[RealtimeVoiceChannels.interruptSession]: {
		args: [sessionId: string];
		result: void;
	};
	[RealtimeVoiceChannels.continueAsText]: {
		args: [sessionId: string];
		result: void;
	};
	[RealtimeVoiceChannels.stopSession]: {
		args: [sessionId: string];
		result: void;
	};
	[RealtimeVoiceChannels.getProviderId]: { args: []; result: string | undefined };
	[RealtimeVoiceChannels.setProviderId]: { args: [providerId: string]; result: void };
	[RealtimeVoiceChannels.getModelId]: { args: []; result: string | undefined };
	[RealtimeVoiceChannels.setModelId]: { args: [modelId: string]; result: void };
	[RealtimeVoiceChannels.getOptions]: { args: []; result: Record<string, unknown> };
	[RealtimeVoiceChannels.setOptions]: {
		args: [options: Record<string, unknown>];
		result: Record<string, unknown>;
	};
}

export interface RealtimeVoiceEventChannelMap {
	[RealtimeVoiceChannels.sessionEvent]: { data: RealtimeVoiceEvent };
}

export interface SttEventChannelMap {
	[SttChannels.realtimeEvent]: { data: SttRealtimeEvent };
}

export interface AppsInvokeChannelMap {
	[AppsChannels.getSettings]: {
		args: [appId: string];
		result: import('./app_window_settings').ResolvedAppWindowSettings;
	};
	[AppsChannels.setSettings]: {
		args: [appId: string, settings: import('./app_window_settings').AppWindowSettings];
		result: import('./app_window_settings').ResolvedAppWindowSettings;
	};
	[AppsChannels.list]: { args: []; result: import('./installed_app_types').App[] };
	[AppsChannels.open]: { args: [appId: string]; result: void };
	[AppsChannels.openRoot]: { args: []; result: void };
	[AppsChannels.delete]: { args: [appId: string]; result: boolean };
	[AppsChannels.addDebug]: {
		args: [folderPath: string];
		result: import('./installed_app_types').App;
	};
	[AppsChannels.selectDebugPath]: { args: []; result: string | undefined };
	[AppsChannels.getStoreValue]: {
		args: [appId: string, key: string];
		result: import('./app_store_types').AppStoreValue | undefined;
	};
	[AppsChannels.setStoreValue]: {
		args: [appId: string, key: string, value: import('./app_store_types').AppStoreValue];
		result: void;
	};
	[AppsChannels.deleteStoreValue]: { args: [appId: string, key: string]; result: void };
}

export interface WindowInvokeChannelMap {
	[WindowChannels.isMaximized]: { args: []; result: boolean };
	[WindowChannels.isFullScreen]: { args: []; result: boolean };
	[WindowChannels.getSize]: { args: []; result: import('./window_size').WindowSize };
	[WindowChannels.setSize]: {
		args: [size: import('./window_size').WindowSize];
		result: void;
	};
	[WindowChannels.showContextMenu]: {
		args: [items: import('./window_types').ContextMenuDescriptor[]];
		result: string | null;
	};
	[WindowChannels.confirmSignOut]: { args: []; result: boolean };
	[WindowChannels.confirmDelete]: { args: [message: string, detail: string]; result: boolean };
	[WindowChannels.confirmSwitch]: { args: [message: string, detail: string, confirmLabel?: string]; result: boolean };
}

export interface WindowSendChannelMap {
	[WindowChannels.minimize]: { args: [] };
	[WindowChannels.maximize]: { args: [] };
	[WindowChannels.close]: { args: [] };
	[WindowChannels.popupMenu]: { args: [] };
	[WindowChannels.openMain]: { args: [] };
	[WindowChannels.showRoute]: { args: [route: string] };
	[WindowChannels.openStart]: { args: [] };
	[WindowChannels.openBots]: { args: [] };
	[WindowChannels.openChannels]: { args: [] };
	[WindowChannels.navigationBarOptionsSet]: {
		args: [options: import('./window_types').AppNavigationBarOptions | null];
	};
	[WindowChannels.navigationBarButtonClick]: { args: [buttonId: string] };
	[WindowChannels.navigationBarSidebarWidthSet]: { args: [width: number | null] };
}

export interface WindowEventChannelMap {
	[WindowChannels.maximizeChange]: { data: boolean };
	[WindowChannels.fullScreenChange]: { data: boolean };
	[WindowChannels.navigationBarOptionsChanged]: {
		data: import('./window_types').AppNavigationBarOptions | null;
	};
	[WindowChannels.navigationBarButtonClicked]: { data: string };
	[WindowChannels.navigationBarSidebarWidthChanged]: { data: number | null };
	[WindowChannels.openRoute]: { data: string };
}

export interface TerminalInvokeChannelMap {
	[TerminalChannels.create]: {
		args: [request: import('./terminal').TerminalCreateRequest];
		result: import('./terminal').TerminalSessionInfo;
	};
	[TerminalChannels.kill]: {
		args: [request: import('./terminal').TerminalKillRequest];
		result: boolean;
	};
	[TerminalChannels.programs]: {
		args: [];
		result: import('./terminal').TerminalProgram[];
	};
	[TerminalChannels.shells]: {
		args: [];
		result: string[];
	};
	[TerminalChannels.locate]: {
		args: [request: import('./terminal').TerminalLocateRequest];
		result: (import('./terminal').TerminalPlace | null)[];
	};
	[TerminalChannels.reveal]: {
		args: [path: string];
		result: void;
	};
}

export interface TerminalSendChannelMap {
	[TerminalChannels.write]: {
		args: [request: import('./terminal').TerminalWriteRequest];
	};
	[TerminalChannels.resize]: {
		args: [request: import('./terminal').TerminalResizeRequest];
	};
	[TerminalChannels.detach]: {
		args: [request: import('./terminal').TerminalKillRequest];
	};
	[TerminalChannels.focus]: {
		args: [focused: boolean];
	};
}

export interface TerminalEventChannelMap {
	[TerminalChannels.data]: { data: import('./terminal').TerminalDataEvent };
	[TerminalChannels.exit]: { data: import('./terminal').TerminalExitEvent };
}

export interface BrowserInvokeChannelMap {
	[BrowserChannels.state]: { args: []; result: import('./browser').BrowserPaneState };
	[BrowserChannels.command]: {
		args: [request: import('./browser').BrowserPaneCommand];
		result: void;
	};
	[BrowserChannels.view]: {
		args: [request: import('./browser').BrowserPaneView | null];
		result: void;
	};
	[BrowserChannels.sources]: { args: [open?: boolean]; result: import('./browser_import').BrowserSource[] };
	[BrowserChannels.importData]: {
		args: [request: import('./browser_import').BrowserImportRequest];
		result: import('./browser_import').BrowserImportSummary;
	};
	[BrowserChannels.importPicked]: {
		args: [request: import('./browser_import').BrowserImportPick];
		result: import('./browser_import').BrowserImportSummary | null;
	};
	[BrowserChannels.suggest]: { args: [text: string]; result: import('./browser_import').BrowserPlace[] };
	[BrowserChannels.bookmarks]: { args: []; result: import('./browser_import').BrowserPlace[] };
	[BrowserChannels.bookmarksAdd]: { args: [place: import('./browser_import').BrowserPlace]; result: void };
	[BrowserChannels.bookmarksUpdate]: {
		args: [url: string, place: import('./browser_import').BrowserPlace];
		result: void;
	};
	[BrowserChannels.bookmarksDelete]: { args: [urls: string[]]; result: void };
	[BrowserChannels.bookmarksMove]: { args: [urls: string[], folder: string]; result: void };
	[BrowserChannels.bookmarksRestore]: { args: []; result: void };
	[BrowserChannels.bookmarkFolders]: { args: []; result: string[] };
	[BrowserChannels.folderAdd]: { args: [parent: string, name: string]; result: string };
	[BrowserChannels.folderRename]: { args: [path: string, name: string]; result: void };
	[BrowserChannels.folderDelete]: { args: [path: string]; result: void };
	[BrowserChannels.library]: { args: []; result: import('./browser_import').BrowserLibraryCounts };
	[BrowserChannels.bookmarksClear]: { args: []; result: boolean };
	[BrowserChannels.bookmarksExport]: { args: []; result: boolean };
	[BrowserChannels.history]: { args: []; result: import('./browser_import').BrowserVisit[] };
	[BrowserChannels.historyDelete]: { args: [url: string]; result: void };
	[BrowserChannels.historyClear]: { args: []; result: boolean };
	[BrowserChannels.siteDataClear]: { args: []; result: boolean };
	[BrowserChannels.searchSet]: { args: [search: string]; result: void };
	[BrowserChannels.passwordsStatus]: { args: []; result: import('./browser_import').BrowserPasswordStatus };
	[BrowserChannels.passwordsImport]: { args: []; result: number | null };
	[BrowserChannels.passwordsList]: { args: []; result: import('./browser_import').BrowserLogin[] };
	[BrowserChannels.passwordsClear]: { args: []; result: boolean };
	[BrowserChannels.passwordsUpdate]: {
		args: [id: string, change: import('./browser_import').BrowserLoginChange];
		result: void;
	};
	[BrowserChannels.passwordsDelete]: { args: [id: string]; result: boolean };
	[BrowserChannels.passwordsOffer]: { args: [targetId: string, answer: 'save' | 'never' | 'dismiss']; result: void };
	[BrowserChannels.passwordsNever]: { args: []; result: string[] };
	[BrowserChannels.passwordsNeverRemove]: { args: [site: string]; result: void };
	[BrowserChannels.passwordsMatch]: { args: [targetId: string]; result: import('./browser_import').BrowserLogin[] };
	[BrowserChannels.passwordsFill]: { args: [targetId: string, id: string]; result: void };
	[BrowserChannels.passwordsUnlock]: { args: [password: string | null, targetId?: string]; result: void };
	[BrowserChannels.passwordsLock]: { args: []; result: void };
	[BrowserChannels.passwordsPrimarySet]: { args: [current: string, next: string | null, touch: boolean]; result: void };
	[BrowserChannels.passwordsAdd]: { args: [change: import('./browser_import').BrowserLoginChange]; result: void };
	[BrowserChannels.passwordsRestore]: { args: []; result: void };
	[BrowserChannels.passwordsReveal]: { args: [id: string, passphrase?: string]; result: string };
	[BrowserChannels.passwordsCopy]: { args: [id: string, passphrase?: string]; result: void };
	[BrowserChannels.passwordsExport]: { args: [passphrase?: string]; result: boolean };
	[BrowserChannels.addressesList]: { args: []; result: import('./browser_import').BrowserAddress[] };
	[BrowserChannels.addressesSave]: {
		args: [id: string | null, values: import('./browser_import').BrowserAddressValues];
		result: void;
	};
	[BrowserChannels.addressesDelete]: { args: [id: string]; result: boolean };
	[BrowserChannels.downloadAnswer]: {
		args: [id: string, answer: 'save' | 'cancel' | 'dismiss' | 'show'];
		result: void;
	};
	[BrowserChannels.loginAnswer]: {
		args: [targetId: string, request: number, credentials: { username: string; password: string } | null];
		result: void;
	};
	[BrowserChannels.permissionAnswer]: { args: [targetId: string, answer: 'allow' | 'block' | 'dismiss']; result: void };
	[BrowserChannels.dangerContinue]: { args: [targetId: string]; result: void };
	[BrowserChannels.detach]: { args: []; result: void };
	[BrowserChannels.connections]: { args: []; result: import('./browser').BrowserConnections };
	[BrowserChannels.connectionsSet]: { args: [connections: import('./browser').BrowserConnections]; result: void };
	[BrowserChannels.torFind]: { args: []; result: string | null };
	[BrowserChannels.vpn]: { args: []; result: import('./vpn').VpnStatus };
	[BrowserChannels.vpnLocations]: { args: []; result: import('./vpn').VpnLocation[] };
	[BrowserChannels.vpnConnect]: { args: [locationId: string]; result: void };
	[BrowserChannels.vpnDisconnect]: { args: []; result: void };
	[BrowserChannels.cursor]: { args: []; result: boolean };
	[BrowserChannels.cursorSet]: { args: [enabled: boolean]; result: void };
	[BrowserChannels.reopenTabs]: { args: []; result: boolean };
	[BrowserChannels.agentProfile]: { args: []; result: boolean };
	[BrowserChannels.agentProfileCarry]: { args: []; result: { logins: number; signIns: number } };
	[BrowserChannels.agentProfileDelete]: { args: []; result: boolean };
	[BrowserChannels.reopenTabsSet]: { args: [enabled: boolean]; result: void };
}

export interface BrowserEventChannelMap {
	[BrowserChannels.changed]: { data: import('./browser').BrowserPaneState };
	[BrowserChannels.shortcut]: { data: import('./browser').BrowserShortcut };
	[BrowserChannels.vpnChanged]: { data: import('./vpn').VpnStatus };
	[BrowserChannels.held]: { data: null };
	[BrowserChannels.managePasswords]: { data: null };
	[BrowserChannels.passwordsLocked]: { data: string };
}

export interface AuthInvokeChannelMap {
	[AuthChannels.getState]: { args: []; result: import('./auth_types').AuthState };
	[AuthChannels.signIn]: {
		args: [credentials: import('./auth_types').AuthCredentials];
		result: import('./auth_types').AuthState;
	};
	[AuthChannels.signInWithGoogle]: { args: []; result: void };
	[AuthChannels.signUp]: {
		args: [input: import('./auth_types').SignUpInput];
		result: import('./auth_types').AuthState;
	};
	[AuthChannels.resendConfirmation]: { args: [email: string]; result: void };
	[AuthChannels.requestPasswordReset]: { args: [email: string]; result: void };
	[AuthChannels.updatePassword]: {
		args: [password: string];
		result: import('./auth_types').AuthState;
	};
	[AuthChannels.signOut]: { args: []; result: import('./auth_types').AuthState };
	[AuthChannels.usage]: { args: []; result: import('./auth_types').AccountUsage | null };
	[AuthChannels.credits]: { args: []; result: import('./auth_types').AccountCredits | null };
	[AuthChannels.buyCredits]: { args: [pack: string]; result: void };
}

export interface CloudInvokeChannelMap {
	[CloudChannels.listSessions]: {
		args: [];
		result: import('./cloud_types').CloudChatSession[];
	};
	[CloudChannels.upsertSession]: {
		args: [input: import('./cloud_types').CloudChatSessionInput];
		result: import('./cloud_types').CloudChatSession;
	};
	[CloudChannels.deleteSession]: { args: [sessionId: string]; result: void };
	[CloudChannels.listMessages]: {
		args: [sessionId: string];
		result: import('./cloud_types').CloudChatMessage[];
	};
	[CloudChannels.upsertMessage]: {
		args: [input: import('./cloud_types').CloudChatMessageInput];
		result: import('./cloud_types').CloudChatMessage;
	};
	[CloudChannels.uploadFile]: {
		args: [input: import('./cloud_types').CloudFileUpload];
		result: import('./cloud_types').CloudFile;
	};
	[CloudChannels.downloadFile]: { args: [fileId: string]; result: ArrayBuffer };
	[CloudChannels.deleteFile]: { args: [fileId: string]; result: void };
	[CloudChannels.watchSession]: { args: [sessionId: string]; result: void };
	[CloudChannels.unwatchSession]: { args: [sessionId: string]; result: void };
}

export interface InvokeChannelMap
	extends
		MemoryInvokeChannelMap,
		AppInvokeChannelMap,
		AgentInvokeChannelMap,
		CodingInvokeChannelMap,
		RecorderInvokeChannelMap,
		TaskInvokeChannelMap,
		SkillsInvokeChannelMap,
		PluginsInvokeChannelMap,
		ScriptsInvokeChannelMap,
		EventsInvokeChannelMap,
		ServicesInvokeChannelMap,
		LibraryInvokeChannelMap,
		McpInvokeChannelMap,
		DriveInvokeChannelMap,
		ProviderStoreInvokeChannelMap,
		SearchInvokeChannelMap,
		DataInvokeChannelMap,
		StorageInvokeChannelMap,
		DatabaseInvokeChannelMap,
		WindowInvokeChannelMap,
		EmbeddingInvokeChannelMap,
		ImageInvokeChannelMap,
		SoundInvokeChannelMap,
		SpeechInvokeChannelMap,
		RealtimeVoiceInvokeChannelMap,
		SttInvokeChannelMap,
		TextInvokeChannelMap,
		VideoInvokeChannelMap,
		AppsInvokeChannelMap,
		TerminalInvokeChannelMap,
		BrowserInvokeChannelMap,
		AuthInvokeChannelMap,
		CloudInvokeChannelMap,
		WorkspacesInvokeChannelMap {}

export interface AgentSendChannelMap {
	[AgentChannels.pickPromptFile]: {
		args: [filePath: string];
	};
	[AgentChannels.holdPromptFiles]: {
		args: [drafts: Record<string, string[]>, anonymous: Record<string, string[]>];
	};
	[AgentChannels.leaveWorkspaceFile]: {
		args: [filePath: string, content: string, expected: string, workspaceId?: string];
	};
}

export interface SendChannelMap extends WindowSendChannelMap, TerminalSendChannelMap, AgentSendChannelMap {
	[AppChannels.refreshMicrophones]: { args: [] };
}

export interface AppEventChannelMap {
	[AppChannels.microphoneInputChanged]: { data: string };
	[AppChannels.shortcut]: { data: import('./app_types').ShortcutId };
	[AppChannels.modelsChanged]: { data: void };
	[AppChannels.trayEnabledChanged]: { data: boolean };
	[AppChannels.updateAvailable]: { data: string | null };
	[AppChannels.privacyChanged]: { data: import('./privacy').PrivacyState };
	[AppChannels.chatFullWidthChanged]: { data: boolean };
	[AppChannels.chatOutlineChanged]: { data: boolean };
	[AppChannels.keepAwakeChanged]: { data: boolean };
	[AppChannels.followsChanged]: { data: import('./follows').Follows };
	[AppChannels.lockChanged]: { data: import('./lock').LockState };
	[AppChannels.soundFeedbackEnabledChanged]: { data: boolean };
	[AppChannels.chatTextSizeChanged]: { data: import('./app_types').ChatTextSize };
	[AppChannels.fontChanged]: { data: import('./app_types').AppFont };
	[AppChannels.iconStrokeChanged]: { data: number };
	[AppChannels.languageChanged]: { data: import('./app_types').AppLanguage };
	[AppChannels.zoomFactorChanged]: { data: import('./app_types').ZoomFactor };
	[AppChannels.themesChanged]: { data: void };
	[AppChannels.channelsChanged]: { data: void };
	[AppChannels.themeModeChanged]: { data: import('./app_types').AppThemeData };
}

export interface StorageEventChannelMap {
	[StorageChannels.operationStatusChanged]: {
		data: import('./storage_types').StorageOperationStatus;
	};
}

export interface AuthEventChannelMap {
	[AuthChannels.stateChanged]: { data: import('./auth_types').AuthState };
}

export interface WorkspacesInvokeChannelMap {
	[WorkspacesChannels.list]: {
		args: [];
		result: import('./workspaces_types').WorkspacesState;
	};
	[WorkspacesChannels.select]: { args: [id: string]; result: void };
	[WorkspacesChannels.pick]: { args: []; result: string | null };
	[WorkspacesChannels.pickExcluded]: { args: [id?: string]; result: string[] };
	[WorkspacesChannels.create]: {
		args: [excluded: string[]];
		result: import('./workspaces_types').WorkspaceInfo;
	};
	[WorkspacesChannels.setExcluded]: { args: [id: string, excluded: string[]]; result: void };
	[WorkspacesChannels.rename]: { args: [id: string, name: string]; result: void };
	[WorkspacesChannels.locate]: { args: [id: string]; result: boolean };
	[WorkspacesChannels.openWindow]: { args: [id: string]; result: void };
	[WorkspacesChannels.pickImage]: { args: [id: string]; result: boolean };
	[WorkspacesChannels.removeImage]: { args: [id: string]; result: void };
	[WorkspacesChannels.setPreset]: { args: [id: string, preset: number]; result: void };
	[WorkspacesChannels.setShape]: { args: [id: string, shape: import('./workspaces_types').WorkspaceShape]; result: void };
	[WorkspacesChannels.setRoute]: { args: [id: string, route: import('./browser').BrowserRoute]; result: void };
	[WorkspacesChannels.setSealed]: { args: [id: string, sealed: boolean]; result: void };
	[WorkspacesChannels.caseInfo]: { args: [id: string]; result: import('./case').CaseInfo };
	[WorkspacesChannels.caseOpen]: { args: [id: string, file: string]; result: void };
	[WorkspacesChannels.caseExport]: { args: [id: string]; result: string | null };
	[WorkspacesChannels.caseCheck]: { args: []; result: import('./case').BundleCheck | null };
	[WorkspacesChannels.caseTimestampService]: { args: [id: string]; result: string };
	[WorkspacesChannels.caseTimestampServiceSet]: { args: [id: string, url: string]; result: void };
	[WorkspacesChannels.caseTimestamp]: { args: [id: string]; result: { file: string; digest: string } };
	[WorkspacesChannels.contents]: {
		args: [id: string];
		result: import('./workspaces_types').WorkspaceContents;
	};
	[WorkspacesChannels.reveal]: { args: [id: string]; result: void };
	[WorkspacesChannels.remove]: {
		args: [id: string, deleteChats: boolean];
		result: import('./workspaces_types').LeftIndex | null;
	};
}

export interface PluginsEventChannelMap {
	[PluginsChannels.installProgress]: {
		data: import('./plugin_types').PluginInstallProgress;
	};
}

export interface WorkspacesEventChannelMap {
	[WorkspacesChannels.changed]: { data: void };
}

export interface CloudEventChannelMap {
	[CloudChannels.sessionChanged]: { data: import('./cloud_types').CloudChange };
}

export interface TextEventChannelMap {
	[TextChannels.delta]: { data: { id: string; delta: string } };
}

export interface EventChannelMap
	extends
		TextEventChannelMap,
		AppEventChannelMap,
		AgentEventChannelMap,
		CodingEventChannelMap,
		RecorderEventChannelMap,
		StorageEventChannelMap,
		WindowEventChannelMap,
		RealtimeVoiceEventChannelMap,
		SttEventChannelMap,
		TerminalEventChannelMap,
		BrowserEventChannelMap,
		AuthEventChannelMap,
		CloudEventChannelMap,
		PluginsEventChannelMap,
		ScriptsEventChannelMap,
		EventsEventChannelMap,
		WorkspacesEventChannelMap {}

export interface MemoryInvokeChannelMap {
	[MemoryChannels.getConfig]: { args: []; result: MemoryConfig };
	[MemoryChannels.configure]: { args: [patch: Partial<MemoryConfig>]; result: MemoryConfig };
	[MemoryChannels.refresh]: { args: []; result: MemoryStatus };
	[MemoryChannels.status]: { args: []; result: MemoryStatus };
	[MemoryChannels.list]: { args: []; result: MemoryEntry[] };
	[MemoryChannels.read]: { args: []; result: string };
	[MemoryChannels.edit]: { args: [markdown: string, expected?: string]; result: void };
	[MemoryChannels.update]: { args: [id: string, fact: string]; result: void };
	[MemoryChannels.forget]: {
		args: [match: string];
		result: { removed: number; facts: string[] };
	};
	[MemoryChannels.clear]: { args: []; result: void };
	[BotChannels.list]: { args: []; result: Bot[] };
	[BotChannels.all]: { args: []; result: import('./bot').BotChats[] };
	[BotChannels.create]: { args: [input: BotInput, workspace?: string]; result: Bot };
	[BotChannels.update]: { args: [id: string, input: BotInput, change?: BotChange]; result: Bot };
	[BotChannels.remove]: { args: [id: string]; result: void };
	[BotChannels.move]: { args: [id: string, workspace: string]; result: void };
	[BotChannels.copy]: { args: [id: string, workspace: string]; result: void };
	[BotChannels.start]: { args: [id: string, sessionId: string, program?: import('./terminal').ChatProgram]; result: void };
	[BotChannels.sessions]: { args: [id?: string]; result: import('./agent_types').AgentSessionSummary[] };
	[BotChannels.run]: { args: [id: string, task: string]; result: void };
	[BotChannels.pause]: { args: [id: string, paused: boolean, target: import('./bot').BotPauseTarget]; result: void };
	[BotChannels.hook]: { args: [id: string, task: string]; result: { port: number; token: string } };
	[BotChannels.folder]: { args: [root?: string]; result: string | undefined };
	[BotChannels.directory]: { args: [root?: string]; result: string | undefined };
	[BotChannels.openMemory]: { args: [id: string]; result: void };
	[BotChannels.memories]: { args: [id: string]; result: MemoryEntry[] };
	[BotChannels.forget]: { args: [id: string, match: string]; result: void };
	[BotChannels.board]: { args: []; result: import('./board').BoardNote[] };
	[BotChannels.unpost]: { args: [id: string]; result: void };
}
