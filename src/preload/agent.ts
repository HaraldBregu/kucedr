import { typedInvokeUnwrap, typedOn, typedSend, typedSendSync } from '../shared/ipc_types';
import { AgentChannels } from '../shared/ipc_channels_definitions';
import type { AgentApi } from './index.d';
import type { PublicProvider } from '../shared';
import type {
	AgentHistoryMessage,
	AgentPromptInputCapabilities,
	AgentResponseEvent,
	AgentRunOptions,
	AgentSessionSearchResult,
	AgentSessionSummary,
	ChatCategories,
	AgentToolPermissionDecision,
	AgentToolPermissionScope,
	AgentUserInputAnswer,
	AgentUserInputScope,
	ModelReasoningEffort,
} from '../shared/agent_types';
import { CHAT_TITLE_MAX, MAIN_AGENT_ID, MODEL_REASONING_EFFORTS } from '../shared/agent_types';
import { normalizeAgentInputFiles } from '../shared/agent_files';
import type { RagIndexResult, RagMatch } from '../main/agent/knowledge/rag';
import type { RagConfiguration } from '../shared/rag_types';
import type { RagStatus } from '../shared/rag_status';
import type {
	PermissionsSchema,
	PermissionsView,
} from '../main/agent/permissions/permissions_types';
import type { ChatHarness } from '../shared/coding_types';
import { trimMessage } from '../shared/trim';
import { optionalPath, optionalStringList, optionalTrimmedString } from './normalize';

function isModelReasoningEffort(value: unknown): value is ModelReasoningEffort {
	return MODEL_REASONING_EFFORTS.includes(value as ModelReasoningEffort);
}

function normalizeAgentSendRuntimeOptions(options?: AgentRunOptions): AgentRunOptions | undefined {
	if (!options) return undefined;
	const files = normalizeAgentInputFiles(options.files);
	const normalized: AgentRunOptions = {
		...(optionalTrimmedString(options.runId)
			? { runId: optionalTrimmedString(options.runId) }
			: {}),
		...(optionalTrimmedString(options.sessionId)
			? { sessionId: optionalTrimmedString(options.sessionId) }
			: {}),
		...(optionalTrimmedString(options.workspaceId)
			? { workspaceId: optionalTrimmedString(options.workspaceId) }
			: {}),
		...(optionalTrimmedString(options.bot) ? { bot: optionalTrimmedString(options.bot) } : {}),
		...(options.reuseLastUserMessage === true ? { reuseLastUserMessage: true } : {}),
		...(options.draft === true ? { draft: true } : {}),
		...(optionalTrimmedString(options.replyTo)
			? { replyTo: optionalTrimmedString(options.replyTo) }
			: {}),
		...(optionalTrimmedString(options.providerId)
			? { providerId: optionalTrimmedString(options.providerId) }
			: {}),
		...(optionalTrimmedString(options.model)
			? { model: optionalTrimmedString(options.model) }
			: {}),
		...(isModelReasoningEffort(options.effort) ? { effort: options.effort } : {}),
		...(options.contextMode === 'minimal' || options.contextMode === 'workspace'
			? { contextMode: options.contextMode }
			: typeof options.lightContext === 'boolean'
				? { contextMode: options.lightContext ? 'minimal' : 'workspace' }
				: {}),
		...(optionalStringList(options.toolsAllow)
			? { toolsAllow: optionalStringList(options.toolsAllow) }
			: {}),
		...(optionalStringList(options.toolsDeny)
			? { toolsDeny: optionalStringList(options.toolsDeny) }
			: {}),
		...(files ? { files } : {}),
	};
	return Object.keys(normalized).length > 0 ? normalized : undefined;
}

function sendAgent(
	channel: typeof AgentChannels.send,
	message: string,
	options?: AgentRunOptions,
	onEvent?: (event: AgentResponseEvent) => void
): Promise<string> {
	const runId = optionalTrimmedString(options?.runId) || crypto.randomUUID();
	const runtimeOptions = normalizeAgentSendRuntimeOptions({ ...options, runId });

	let finished = false;
	const deliverEvent = (event: AgentResponseEvent): void => {
		if (event.runId !== runId) return;
		if (event.type === 'run_finished' && event.agentId === MAIN_AGENT_ID) {
			if (finished) return;
			finished = true;
		}
		onEvent?.(event);
	};
	const offResponse = typedOn(AgentChannels.response, deliverEvent);

	return (
		runtimeOptions
			? typedInvokeUnwrap(channel, message, runtimeOptions)
			: typedInvokeUnwrap(channel, message)
	).then((result) => {
		if (result.finished) deliverEvent(result.finished);
		return result.text;
	}).finally(offResponse);
}

export const agent: AgentApi = {
	send: (
		message: string,
		options?: AgentRunOptions,
		onEvent?: (event: AgentResponseEvent) => void
	): Promise<string> => {
		return sendAgent(AgentChannels.send, message, options, onEvent);
	},
	onResponse: (listener) => typedOn(AgentChannels.response, listener),
	cancel: (runId: string): Promise<boolean> => {
		const normalizedRunId = optionalTrimmedString(runId);
		if (!normalizedRunId) throw new Error('Invalid assistant run id.');
		return typedInvokeUnwrap(AgentChannels.cancel, normalizedRunId);
	},
	followUp: (runId, followUp) => {
		const text = typeof followUp?.text === 'string' ? trimMessage(followUp.text) : undefined;
		if (!optionalTrimmedString(runId)) throw new Error('Invalid assistant run id.');
		if (!optionalTrimmedString(followUp?.id) || !text) throw new Error('Invalid follow-up.');
		return typedInvokeUnwrap(AgentChannels.followUp, runId, { id: followUp.id, text });
	},
	cancelFollowUp: (runId, id) => {
		if (!optionalTrimmedString(runId)) throw new Error('Invalid assistant run id.');
		if (!optionalTrimmedString(id)) throw new Error('Invalid follow-up.');
		return typedInvokeUnwrap(AgentChannels.cancelFollowUp, runId, id);
	},
	respondToolPermission: (
		scope: AgentToolPermissionScope,
		decision: AgentToolPermissionDecision
	): Promise<boolean> => {
		return typedInvokeUnwrap(AgentChannels.respondToolPermission, scope, decision);
	},
	respondUserInput: (
		scope: AgentUserInputScope,
		answers: AgentUserInputAnswer[]
	): Promise<boolean> => {
		return typedInvokeUnwrap(AgentChannels.respondUserInput, scope, answers);
	},
	getContextWindow: () => typedInvokeUnwrap(AgentChannels.getContextWindow),
	getPromptInputCapabilities: (model?: { providerId: string; modelId: string } | { harness: string }): Promise<AgentPromptInputCapabilities | null> => {
		return typedInvokeUnwrap(AgentChannels.getPromptInputCapabilities, model);
	},
	listSessions: (includeAll = false, elsewhere = false): Promise<AgentSessionSummary[]> => {
		return typedInvokeUnwrap(AgentChannels.listSessions, includeAll, elsewhere);
	},
	getRunInsights: (sessionId, run) => typedInvokeUnwrap(AgentChannels.getRunInsights, sessionId, run),
	getSpendReport: () => typedInvokeUnwrap(AgentChannels.getSpendReport),
	getSpendSummary: () => typedInvokeUnwrap(AgentChannels.getSpendSummary),
	getCredits: (sessionId) => typedInvokeUnwrap(AgentChannels.getCredits, sessionId),
	getFolder: (sessionId) => typedInvokeUnwrap(AgentChannels.getFolder, sessionId),
	openFolder: (sessionId) => typedInvokeUnwrap(AgentChannels.openFolder, sessionId),
	getRepository: (sessionId) => typedInvokeUnwrap(AgentChannels.getRepository, sessionId),
	getPullRequest: (sessionId) => typedInvokeUnwrap(AgentChannels.getPullRequest, sessionId),
	startWorktree: (sessionId, branch) => typedInvokeUnwrap(AgentChannels.startWorktree, sessionId, branch),
	switchBranch: (sessionId, branch) => typedInvokeUnwrap(AgentChannels.switchBranch, sessionId, branch),
	stageFiles: (sessionId, staged, paths) => typedInvokeUnwrap(AgentChannels.stageFiles, sessionId, staged, paths),
	commitFiles: (sessionId, message) => typedInvokeUnwrap(AgentChannels.commitFiles, sessionId, message),
	fetchBranch: (sessionId) => typedInvokeUnwrap(AgentChannels.fetchBranch, sessionId),
	pullBranch: (sessionId) => typedInvokeUnwrap(AgentChannels.pullBranch, sessionId),
	pushBranch: (sessionId) => typedInvokeUnwrap(AgentChannels.pushBranch, sessionId),
	searchSessions: (query: string): Promise<AgentSessionSearchResult[]> => {
		return typedInvokeUnwrap(AgentChannels.searchSessions, query);
	},
	viewSession: (sessionId: string | null): Promise<void> => {
		return typedInvokeUnwrap(AgentChannels.viewSession, sessionId);
	},
	onOpenSession: (listener) => typedOn(AgentChannels.openSession, listener),
	onSessionsChanged: (listener) => typedOn(AgentChannels.sessionsChanged, listener),
	onRunStarted: (listener) => typedOn(AgentChannels.runStarted, listener),
	openSessionsFolder: (): Promise<void> => {
		return typedInvokeUnwrap(AgentChannels.openSessionsFolder);
	},
	openSessionFolder: (sessionId: string): Promise<void> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.openSessionFolder, normalizedSessionId);
	},
	renameSession: (sessionId: string, title: string): Promise<void> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		const normalizedTitle = optionalTrimmedString(title);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		if (!normalizedTitle || normalizedTitle.length > CHAT_TITLE_MAX)
			throw new Error(`Chat title must be between 1 and ${CHAT_TITLE_MAX} characters.`);
		return typedInvokeUnwrap(AgentChannels.renameSession, normalizedSessionId, normalizedTitle);
	},
	pinSession: (sessionId: string, pinned: boolean): Promise<void> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.pinSession, normalizedSessionId, pinned);
	},
	getSessionModel: (sessionId: string) => {
		return typedInvokeUnwrap(AgentChannels.getSessionModel, sessionId);
	},
	setSessionModel: (sessionId: string, model: { providerId: string; modelId: string } | { harness: ChatHarness }): Promise<boolean> => {
		return typedInvokeUnwrap(AgentChannels.setSessionModel, sessionId, model);
	},
	moveSession: (sessionId: string, workspaceId: string): Promise<void> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.moveSession, normalizedSessionId, workspaceId);
	},
	categorizeSession: (sessionId: string, category: string | null): Promise<void> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.categorizeSession, normalizedSessionId, category);
	},
	getCategories: (workspaceId?: string): Promise<ChatCategories | null> =>
		typedInvokeUnwrap(AgentChannels.getCategories, workspaceId),
	setCategories: (categories: ChatCategories, workspaceId?: string): Promise<void> =>
		typedInvokeUnwrap(AgentChannels.setCategories, categories, workspaceId),
	archiveSession: (sessionId: string, archived: boolean): Promise<void> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.archiveSession, normalizedSessionId, archived);
	},
	getLastMessages: (sessionId: string): Promise<AgentHistoryMessage[]> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.lastMessages, normalizedSessionId);
	},
	getSessionSnapshot: (sessionId) => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.sessionSnapshot, normalizedSessionId);
	},
	compactSession: (sessionId) => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.compactSession, normalizedSessionId);
	},
	editUserMessage: (
		sessionId: string,
		userOffsetFromEnd: number,
		content?: string
	): Promise<boolean> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		const normalizedContent = typeof content === 'string' ? trimMessage(content) : undefined;
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		if (!Number.isSafeInteger(userOffsetFromEnd) || userOffsetFromEnd < 0)
			throw new Error('Invalid user message offset.');
		if (content !== undefined && !normalizedContent)
			throw new Error('Invalid user message content.');
		return typedInvokeUnwrap(
			AgentChannels.editUserMessage,
			normalizedSessionId,
			userOffsetFromEnd,
			normalizedContent
		);
	},
	rateMessage: (sessionId: string, runId: string, rating: 'good' | 'bad' | null): Promise<boolean> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		const normalizedRunId = optionalTrimmedString(runId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		if (!normalizedRunId) throw new Error('Invalid run id.');
		if (rating !== null && rating !== 'good' && rating !== 'bad') throw new Error('Invalid rating.');
		return typedInvokeUnwrap(AgentChannels.rateMessage, normalizedSessionId, normalizedRunId, rating);
	},
	clearMessages: (sessionId: string): Promise<void> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.clearMessages, normalizedSessionId);
	},
	deleteSession: (sessionId: string): Promise<void> => {
		const normalizedSessionId = optionalTrimmedString(sessionId);
		if (!normalizedSessionId) throw new Error('Invalid assistant session id.');
		return typedInvokeUnwrap(AgentChannels.deleteSession, normalizedSessionId);
	},
	getWorkspaceLocation: (): Promise<string> => {
		return typedInvokeUnwrap(AgentChannels.getWorkspaceLocation);
	},
	listWorkspaceFiles: (bot) => {
		return typedInvokeUnwrap(AgentChannels.listWorkspaceFiles, bot);
	},
	onWorkspaceChanged: (callback) => {
		return typedOn(AgentChannels.workspaceChanged, callback);
	},
	readWorkspaceFile: (filePath: string, workspaceId?: string): Promise<string> => {
		const normalizedFilePath = optionalPath(filePath);
		if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
		return typedInvokeUnwrap(AgentChannels.readWorkspaceFile, normalizedFilePath, workspaceId);
	},
	readPromptFile: (filePath: string): Promise<Uint8Array> => {
		const normalizedFilePath = optionalPath(filePath);
		if (!normalizedFilePath) throw new Error('Invalid prompt file path.');
		return typedInvokeUnwrap(AgentChannels.readPromptFile, normalizedFilePath);
	},
	savePromptFile: (name, data, sessionId) =>
		typedInvokeUnwrap(AgentChannels.savePromptFile, name, data, sessionId),
	dropPromptFile: (filePath) => typedInvokeUnwrap(AgentChannels.dropPromptFile, filePath),
	holdPromptFiles: (drafts, anonymous) => typedSend(AgentChannels.holdPromptFiles, drafts, anonymous),
	readWorkspaceAsset: (filePath) => {
		const normalizedFilePath = optionalPath(filePath);
		if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
		return typedInvokeUnwrap(AgentChannels.readWorkspaceAsset, normalizedFilePath);
	},
	writeWorkspaceFile: (filePath, content, workspaceId) => {
		const normalizedFilePath = optionalPath(filePath);
		if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
		if (typeof content !== 'string') throw new Error('Invalid workspace file content.');
		return typedInvokeUnwrap(AgentChannels.writeWorkspaceFile, normalizedFilePath, content, workspaceId);
	},
	leaveWorkspaceFile: (filePath, content, expected, workspaceId) =>
		typedSendSync(AgentChannels.leaveWorkspaceFile, filePath, content, expected, workspaceId) === true,
	writeWorkspaceMarkdown: (filePath, content) => {
		const normalizedFilePath = optionalPath(filePath);
		if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
		if (typeof content !== 'string') throw new Error('Invalid workspace file content.');
		return typedInvokeUnwrap(AgentChannels.writeWorkspaceMarkdown, normalizedFilePath, content);
	},
	importWorkspaceAsset: (documentPath, name, data) => {
		const normalizedDocumentPath = optionalPath(documentPath);
		if (!normalizedDocumentPath) throw new Error('Invalid workspace file path.');
		const normalizedName = optionalTrimmedString(name);
		if (!normalizedName) throw new Error('Invalid workspace file name.');
		if (!(data instanceof Uint8Array)) throw new Error('Invalid workspace asset data.');
		return typedInvokeUnwrap(AgentChannels.importWorkspaceAsset, normalizedDocumentPath, normalizedName, data);
	},
	cleanWorkspaceAssets: (documentPath) => {
		const normalizedDocumentPath = optionalPath(documentPath);
		if (!normalizedDocumentPath) throw new Error('Invalid workspace file path.');
		return typedInvokeUnwrap(AgentChannels.cleanWorkspaceAssets, normalizedDocumentPath);
	},
	createWorkspaceFile: (parentPath, name) => {
		if (typeof parentPath !== 'string') throw new Error('Invalid workspace parent path.');
		const normalizedName = optionalTrimmedString(name);
		if (!normalizedName) throw new Error('Invalid workspace file name.');
		return typedInvokeUnwrap(AgentChannels.createWorkspaceFile, parentPath, normalizedName);
	},
	duplicateWorkspaceFile: (filePath) => {
		const normalizedFilePath = optionalPath(filePath);
		if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
		return typedInvokeUnwrap(AgentChannels.duplicateWorkspaceFile, normalizedFilePath);
	},
	archiveWorkspaceEntry: (entryPath, action) => {
		const normalizedEntryPath = optionalPath(entryPath);
		if (!normalizedEntryPath) throw new Error('Invalid workspace file path.');
		if (action !== 'compress' && action !== 'extract' && action !== 'export-downloads' && action !== 'export-choose')
			throw new Error('Invalid workspace archive action.');
		return typedInvokeUnwrap(AgentChannels.archiveWorkspaceEntry, normalizedEntryPath, action);
	},
	createWorkspaceDirectory: (parentPath, name) => {
		if (typeof parentPath !== 'string') throw new Error('Invalid workspace parent path.');
		const normalizedName = optionalTrimmedString(name);
		if (!normalizedName) throw new Error('Invalid workspace folder name.');
		return typedInvokeUnwrap(
			AgentChannels.createWorkspaceDirectory,
			parentPath,
			normalizedName
		);
	},
	importWorkspaceEntries: (destinationDirectoryPath, sourcePaths) =>
		typedInvokeUnwrap(AgentChannels.importWorkspaceEntries, destinationDirectoryPath, sourcePaths),
	transferWorkspaceEntry: (sourcePath, workspaceId, mode, collision) => {
		const normalizedSourcePath = optionalPath(sourcePath);
		if (!normalizedSourcePath) throw new Error('Invalid workspace source path.');
		return typedInvokeUnwrap(AgentChannels.transferWorkspaceEntry, normalizedSourcePath, workspaceId, mode, collision);
	},
	moveWorkspaceEntry: (sourcePath, destinationDirectoryPath) => {
		const normalizedSourcePath = optionalPath(sourcePath);
		if (!normalizedSourcePath) throw new Error('Invalid workspace source path.');
		if (typeof destinationDirectoryPath !== 'string') {
			throw new Error('Invalid workspace destination path.');
		}
		return typedInvokeUnwrap(
			AgentChannels.moveWorkspaceEntry,
			normalizedSourcePath,
			destinationDirectoryPath
		);
	},
	renameWorkspaceEntry: (sourcePath, name) => {
		const normalizedSourcePath = optionalPath(sourcePath);
		if (!normalizedSourcePath) throw new Error('Invalid workspace source path.');
		const normalizedName = optionalTrimmedString(name);
		if (!normalizedName) throw new Error('Invalid workspace entry name.');
		return typedInvokeUnwrap(
			AgentChannels.renameWorkspaceEntry,
			normalizedSourcePath,
			normalizedName
		);
	},
	revealWorkspaceEntry: (entryPath) => {
		const normalizedEntryPath = optionalPath(entryPath);
		if (!normalizedEntryPath) throw new Error('Invalid workspace entry path.');
		return typedInvokeUnwrap(AgentChannels.revealWorkspaceEntry, normalizedEntryPath);
	},
	deleteWorkspaceFile: (filePath) => {
		const normalizedFilePath = optionalPath(filePath);
		if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
		return typedInvokeUnwrap(AgentChannels.deleteWorkspaceFile, normalizedFilePath);
	},
	deleteWorkspaceDirectory: (directoryPath) => {
		const normalizedDirectoryPath = optionalPath(directoryPath);
		if (!normalizedDirectoryPath) throw new Error('Invalid workspace folder path.');
		return typedInvokeUnwrap(AgentChannels.deleteWorkspaceDirectory, normalizedDirectoryPath);
	},
	getProvider: (): Promise<PublicProvider | undefined> => {
		return typedInvokeUnwrap(AgentChannels.getProvider);
	},
	setProvider: (provider: PublicProvider): Promise<boolean> => {
		return typedInvokeUnwrap(AgentChannels.setProvider, provider);
	},
	getModelId: (): Promise<string | undefined> => {
		return typedInvokeUnwrap(AgentChannels.getModelId);
	},
	setModelId: (modelId: string): Promise<boolean> => {
		return typedInvokeUnwrap(AgentChannels.setModelId, modelId);
	},
	getModelScope: () => typedInvokeUnwrap(AgentChannels.getModelScope),
	clearModel: () => typedInvokeUnwrap(AgentChannels.clearModel),
	getModelOptions: (): Promise<Record<string, unknown>> => {
		return typedInvokeUnwrap(AgentChannels.getModelOptions);
	},
	setModelOptions: (options: Record<string, unknown>): Promise<Record<string, unknown>> => {
		return typedInvokeUnwrap(AgentChannels.setModelOptions, options);
	},
	getRunBudget: () => typedInvokeUnwrap(AgentChannels.getRunBudget),
	setRunBudget: (budget) => typedInvokeUnwrap(AgentChannels.setRunBudget, budget),
	getCompactModel: () => typedInvokeUnwrap(AgentChannels.getCompactModel),
	setCompactModel: (settings) => typedInvokeUnwrap(AgentChannels.setCompactModel, settings),
	getSubagentModel: () => typedInvokeUnwrap(AgentChannels.getSubagentModel),
	setSubagentModel: (settings) => typedInvokeUnwrap(AgentChannels.setSubagentModel, settings),
	getToolModel: (kind, profileId) => {
		return typedInvokeUnwrap(AgentChannels.getToolModel, kind, profileId);
	},
	setToolModel: (kind, settings, profileId) => {
		return typedInvokeUnwrap(AgentChannels.setToolModel, kind, settings, profileId);
	},
	getToolProfile: (profileId) => {
		return typedInvokeUnwrap(AgentChannels.getToolProfile, profileId);
	},
	setToolProfileTool: (profileId, tool, settings) => {
		return typedInvokeUnwrap(AgentChannels.setToolProfileTool, profileId, tool, settings);
	},
	policyGet: (): Promise<PermissionsView> => {
		return typedInvokeUnwrap(AgentChannels.policyGet);
	},
	policySet: (permissions: PermissionsSchema): Promise<PermissionsView> => {
		return typedInvokeUnwrap(AgentChannels.policySet, permissions);
	},
	policyReset: (): Promise<PermissionsView> => {
		return typedInvokeUnwrap(AgentChannels.policyReset);
	},
	policyGrants: () => typedInvokeUnwrap(AgentChannels.policyGrants),
	policyRevoke: (profileId) => typedInvokeUnwrap(AgentChannels.policyRevoke, profileId),
	policyUses: () => typedInvokeUnwrap(AgentChannels.policyUses),
	policyPickDirectory: (): Promise<string | undefined> => {
		return typedInvokeUnwrap(AgentChannels.policyPickDirectory);
	},
	policyNormalizeDirectory: (value: string): Promise<string> => {
		return typedInvokeUnwrap(AgentChannels.policyNormalizeDirectory, value);
	},
	ragIndex: (): Promise<RagIndexResult> => {
		return typedInvokeUnwrap(AgentChannels.ragIndex);
	},
	ragGetStatus: (): Promise<RagStatus> => {
		return typedInvokeUnwrap(AgentChannels.ragGetStatus);
	},
	ragCancelIndex: (): Promise<void> => {
		return typedInvokeUnwrap(AgentChannels.ragCancelIndex);
	},
	ragGetConfiguration: (): Promise<RagConfiguration> => {
		return typedInvokeUnwrap(AgentChannels.ragGetConfiguration);
	},
	ragSaveConfiguration: (configuration: RagConfiguration): Promise<RagConfiguration> => {
		return typedInvokeUnwrap(AgentChannels.ragSaveConfiguration, configuration);
	},
	ragSearch: (query: string, topK?: number): Promise<RagMatch[]> => {
		const normalizedQuery = optionalTrimmedString(query);
		if (!normalizedQuery) throw new Error('Invalid search query.');
		return typedInvokeUnwrap(AgentChannels.ragSearch, normalizedQuery, topK);
	},
	ragPickFolder: (): Promise<string | undefined> => {
		return typedInvokeUnwrap(AgentChannels.ragPickFolder);
	},
} satisfies AgentApi;
