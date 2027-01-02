import { harnessPromptCapabilities } from '../agent/attachments/harness';
import { chatHarness } from '../../shared/harness';
import { codingHarnesses } from '../coding/harnesses';
import { authorizeRagDisclosure } from '../agent/knowledge/rag/disclosure';
import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import { readRunInsights } from '../agent/session/insights';
import { readSpendReport } from '../agent/session/spend_report';
import { readUsageEvents } from '../agent/session/events';
import { summary } from '../agent/session/summary';
import { credits } from '../agent/session/credits';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { watch, type FSWatcher } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { openFolder } from '../shared/open_folder';
import { realPath } from '../shared/real_path';
import { dropAttachment } from '../attachments/drop';
import { attachmentsFolder } from '../attachments/folder';
import { held } from '../attachments/held';
import { holdFiles } from '../attachments/hold';
import { pickFile } from '../attachments/pick';
import { readable } from '../attachments/readable';
import { saveAttachment } from '../attachments/save';
import { staged } from '../attachments/staged';
import { unseal } from '../vault/unseal';
import { currentWorkspace } from '../workspaces/current';
import { excludedFolders } from '../workspaces/excluded';
import { follow } from '../workspaces/follow';
import { samePathOrWithin } from '../agent/permissions/same_path_or_within';
import { checkHolds } from '../workspaces/holds';
import { sessionStarter } from '../agent/session/session_starter';
import { infoFile } from '../agent/session/session_info_file';
import { sessionWorkspace } from '../agent/session/session_session_workspace';
import { isAnonymous } from '../agent/session/session_is_anonymous';
import type { IpcModule } from './core/module';
import type { EventBus } from '../event_bus';
import { wrapIpcHandler } from './core/error_handler';
import { AgentChannels, WorkspacesChannels } from '../../shared/ipc_channels_definitions';
import type { Agent } from '../agent/agent';
import type { Chats } from '../agent/chats';
import type { BotHarness } from '../bots/harness';
import type { EveryChat } from '../chats';
import type { LoggerService } from '../shared';
import type { PublicProvider } from '../../shared/provider_types';
import { loadProviders } from '../models';
import { getLanguage, getNotificationsEnabled, getProvider } from '../settings_store';
import { loadTranslations } from '../i18n';
import { forwardRun } from '../channels/forward';
import { listChannels } from '../channels/list';
import { channelRecord } from '../channels/record';
import { channelSessions } from '../channels/sessions';
import { createNotifier } from '../notifications/notifier';
import { eventListeners } from '../events';
import { sessionBot } from '../bots/session';
import { listBots } from '../bots/list';
import { sessionFolder } from '../folder';
import { relist } from '../relist';
import { pullRequest } from '../git/pull';
import { restoreTrees } from '../git/restore';
import { startTree } from '../git/start';
import { gitState } from '../git/state';
import { switchBranch } from '../git/switch';
import { commitFiles } from '../git/commit';
import { pullBranch } from '../git/fetch';
import { pushBranch } from '../git/push';
import { fetchBranch } from '../git/refresh';
import { stageFiles } from '../git/stage';
import type { RunSignal } from '../agent/types';
import { isLocked } from '../lock/state';
import { listSchedules } from '../tasks';
import { exists } from '../tasks/tasks_exists';
import { requireSchedule } from '../tasks/tasks_require_schedule';
import type {
	AgentContextMode,
	AgentMediaModelSettings,
	AgentRunOptions,
	AgentToolModelKind,
	AgentToolPermissionDecision,
	AgentToolPermissionScope,
	AgentUserInputAnswer,
	AgentUserInputScope,
	ChatCategories,
	ModelReasoningEffort,
	WorkspaceChangeEvent,
	WorkspaceTreeEntry,
} from '../../shared/agent_types';
import { CHAT_TITLE_MAX, MODEL_REASONING_EFFORTS } from '../../shared/agent_types';
import {
	AGENT_TOOL_PROFILE_IDS,
	isAgentToolConfigurable,
	type AgentToolConfiguration,
	type AgentToolGrant,
	type AgentToolProfileId,
	type AgentToolReference,
} from '../../shared/agent_tools';
import { normalizeAgentInputFiles } from '../../shared/agent_files';
import {
	readCategories,
	requireUuidSessionId,
	resolveStoredSessionId,
	searchSessions,
	sessionPath,
	writeCategories,
} from '../agent/session';
import { workspacePath } from '../agent/system';
import { presentWorkspace } from '../workspaces/present';
import { readWorkspaces } from '../workspaces/read';
import { resolveWorkspace } from '../workspaces/resolve';
import { existsSync } from 'node:fs';
import { workspaceContents } from '../workspaces/contents';
import { sendToWorkspace } from '../workspaces/send';
import { withinWorkspace } from '../workspaces/within';
import { listWorkspaces } from '../workspaces/list';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { CUSTOM_PROVIDER_ID } from '../../shared/providers/custom';
import {
	getPermissions,
	permissionsView,
	resetPermissions,
	respondToolPermission,
	setPermissions,
	type PermissionRule,
	type PermissionRules,
	type PermissionsSchema,
	type PermissionsView,
} from '../agent/permissions';
import { resolveContextWindow } from '../models/context';
import { getResolvedProvider } from '../settings_store';
import {
	AGENT_RUNTIME_TOOL_IDS,
	getModelId,
	clearModelOverride,
	getModelOptions,
	isModelOverridden,
	getRunBudget,
	setRunBudget,
	getCompactModel,
	getSubagentModel,
	getProviderId,
	getToolConfiguration,
	getToolModel,
	getToolProfile,
	setModelId,
	setModelOptions,
	setCompactModel,
	setSubagentModel,
	setDefaultModel,
	setProviderId,
	setToolProfileTool,
	setToolModel,
} from '../agent/agent_store';
import { modelTools } from '../agent/tools/model/tools';
import { listAgentProfileGrants, revokeAgentProfileGrants } from '../agent/agent_profiles';
import { builtinCapability } from '../agent/execution/capability';
import { isPathWithin } from '../agent/permissions/permissions_path';
import { capabilityScope } from '../agent/permissions/scope';
import { readUses } from '../agent/permissions/uses';
import {
	getRagConfiguration,
	runRagIndexing,
	cancelRagIndexing,
	getRagStatus,
	saveRagConfiguration,
	searchRag,
	type RagIndexResult,
	type RagMatch,
} from '../agent/knowledge/rag';
import type { RagConfiguration } from '../../shared/rag_types';
import { trimMessage } from '../../shared/trim';
import type { WorkspaceAsset } from '../../shared/workspace';
import { readWorkspaceAsset } from './asset';
import { createWorkspaceEntry } from './create';
import { importWorkspaceAsset } from './import';
import { cleanWorkspaceAssets } from './clean';
import { deleteWorkspaceFile } from './delete';
import { deleteWorkspaceDirectory } from './directory';
import { writeWorkspaceMarkdown } from './markdown';
import { writeWorkspaceFile } from './write';
import { duplicateWorkspaceFile } from './duplicate';
import { readWorkspaceTextFile } from './text';
import { moveWorkspaceEntry } from './move';
import { transferWorkspaceEntry } from './transfer';
import { copyIntoWorkspace } from './copy';
import { renameWorkspaceEntry } from './rename';
import { revealWorkspaceEntry } from './reveal';
import { readWorkspaceTree } from './tree';
import { respondUserInput } from '../agent/user_input/user_input_pending';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import type { IpcResult } from '../../shared/ipc_types';
import type { AgentInvokeChannelMap } from '../../shared/ipc_channels_types';
import { AgentRenderer } from './core/agent_renderer';
import { phrase } from '../phrase';
import { isAppRendererPage } from '../protocol';

type AgentSendResult = AgentInvokeChannelMap[typeof AgentChannels.send]['result'];

export interface AgentIpcDeps {
	logger: LoggerService;
	agent: Agent;
	bots: BotHarness;
	chats: EveryChat;
	windows: WindowContextManager;
	apps: AppRegistry;
	showRoute?: (route: string, workspaceId?: string) => void;
}

const TOOL_PERMISSION_DECISIONS: readonly AgentToolPermissionDecision[] = [
	'approve',
	'reject',
	'approve_always',
	'approve_hour',
];

function isToolPermissionDecision(value: unknown): value is AgentToolPermissionDecision {
	return TOOL_PERMISSION_DECISIONS.includes(value as AgentToolPermissionDecision);
}

function toToolPermissionScope(value: unknown): AgentToolPermissionScope {
	if (!isRecord(value)) throw new Error('Invalid tool permission scope.');
	const approvalId = optionalTrimmedString(value.approvalId);
	const runId = optionalTrimmedString(value.runId);
	const toolName = optionalTrimmedString(value.toolName);
	const inputFingerprint = optionalTrimmedString(value.inputFingerprint);
	if (!approvalId || !runId || !toolName || !inputFingerprint)
		throw new Error('Invalid tool permission scope.');
	return {
		approvalId,
		runId,
		toolName,
		inputFingerprint,
	};
}

function toUserInputScope(value: unknown): AgentUserInputScope {
	if (!isRecord(value)) throw new Error('Invalid user input scope.');
	const requestId = optionalTrimmedString(value.requestId);
	const runId = optionalTrimmedString(value.runId);
	const toolCallId = optionalTrimmedString(value.toolCallId);
	const inputFingerprint = optionalTrimmedString(value.inputFingerprint);
	if (!requestId || !runId || !toolCallId || !inputFingerprint)
		throw new Error('Invalid user input scope.');
	return { requestId, runId, toolCallId, inputFingerprint };
}

function toUserInputAnswers(value: unknown): AgentUserInputAnswer[] {
	if (!Array.isArray(value) || value.length < 1)
		throw new Error('Invalid user input answers.');
	const answers = value.map((answer) => {
		if (!isRecord(answer)) throw new Error('Invalid user input answer.');
		const questionId = optionalTrimmedString(answer.questionId);
		const text = optionalTrimmedString(answer.answer);
		if (!questionId || !text || questionId.length > 64 || text.length > 1000)
			throw new Error('Invalid user input answer.');
		return { questionId, answer: text };
	});
	if (new Set(answers.map((answer) => answer.questionId)).size !== answers.length)
		throw new Error('User input answer IDs must be unique.');
	return answers;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function optionalTrimmedString(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	return trimmed || undefined;
}

// A file is named by its path to the last character: a name may start or end with a space.
function optionalPath(value: unknown): string | undefined {
	return typeof value === 'string' && value ? value : undefined;
}

function toToolModelKind(value: unknown): AgentToolModelKind {
	if (value === 'image' || value === 'audio' || value === 'video') {
		return value;
	}
	throw new Error('Invalid tool model kind.');
}

function toAgentMediaModelSettings(value: unknown): AgentMediaModelSettings {
	if (!isRecord(value)) throw new Error('Invalid tool model settings.');
	if (
		typeof value.providerId !== 'string' ||
		typeof value.modelId !== 'string' ||
		!isRecord(value.options)
	) {
		throw new Error('Invalid tool model settings.');
	}
	return {
		providerId: value.providerId.trim(),
		modelId: value.modelId.trim(),
		options: { ...value.options },
	};
}

function toPermissionRules(value: unknown): PermissionRules {
	if (!isRecord(value)) throw new Error('Invalid permission rules.');
	const list = (input: unknown): PermissionRule[] => {
		if (!Array.isArray(input)) throw new Error('Invalid permission rules.');
		return input.map((item) => {
			if (!isRecord(item) || typeof item.root !== 'string' || !item.root.trim() || typeof item.recursive !== 'boolean')
				throw new Error('Invalid permission rules.');
			return { root: item.root, recursive: item.recursive };
		});
	};
	return { allow: list(value.allow), deny: list(value.deny) };
}

function toPermissions(value: unknown): PermissionsSchema {
	if (!isRecord(value)) throw new Error('Invalid permissions.');
	return {
		read: toPermissionRules(value.read),
		write: toPermissionRules(value.write),
		exec: toPermissionRules(value.exec),
	};
}

function toToolProfileId(value: unknown): AgentToolProfileId {
	if (value === 'chat' || value === 'voice' || value === 'tasks')
		return value;
	throw new Error('Invalid tool profile.');
}

function toToolReference(value: unknown): AgentToolReference {
	if (!isRecord(value) || (value.kind !== 'builtin' && value.kind !== 'mcp'))
		throw new Error('Invalid tool reference.');
	if (value.kind === 'builtin') {
		const id = optionalTrimmedString(value.id);
		if (!id) throw new Error('Invalid built-in tool.');
		return { kind: 'builtin', id };
	}
	const serverId = optionalTrimmedString(value.serverId);
	const toolName = optionalTrimmedString(value.toolName);
	if (!serverId || !toolName) throw new Error('Invalid MCP tool.');
	return { kind: 'mcp', serverId, toolName };
}

function toToolConfiguration(value: unknown): AgentToolConfiguration {
	if (
		!isRecord(value) ||
		(value.permission !== 'ask' && value.permission !== 'allow' && value.permission !== 'deny')
	)
		throw new Error('Invalid tool configuration.');
	if (value.permission !== 'allow' || value.expiresAt === undefined)
		return { permission: value.permission };
	if (typeof value.expiresAt !== 'string' || Number.isNaN(Date.parse(value.expiresAt)))
		throw new Error('Invalid tool configuration.');
	return { permission: value.permission, expiresAt: new Date(value.expiresAt).toISOString() };
}

function toolGrants(): Record<AgentToolProfileId, AgentToolGrant[]> {
	return Object.fromEntries(
		AGENT_TOOL_PROFILE_IDS.map((profileId) => [profileId, listAgentProfileGrants(profileId)])
	) as Record<AgentToolProfileId, AgentToolGrant[]>;
}

function isModelReasoningEffort(value: unknown): value is ModelReasoningEffort {
	return MODEL_REASONING_EFFORTS.includes(value as ModelReasoningEffort);
}

function toPublicProvider(providerId: string): PublicProvider | undefined {
	if (providerId === CUSTOM_PROVIDER_ID) {
		const provider = getProvider(CUSTOM_PROVIDER_ID, 'models');
		return provider
			? {
					id: CUSTOM_PROVIDER_ID,
					name: provider.name,
					baseUrl: provider.baseUrl,
					capabilities: 'Custom models',
				}
			: undefined;
	}
	const catalogProvider = loadProviders().find((provider) => provider.id === providerId);
	if (!catalogProvider) return undefined;
	return {
		id: catalogProvider.id,
		name: catalogProvider.name,
		baseUrl: catalogProvider.baseUrl,
		...(catalogProvider.capabilities ? { capabilities: catalogProvider.capabilities } : {}),
		...(catalogProvider.apiConfiguration
			? { apiConfiguration: catalogProvider.apiConfiguration }
			: {}),
	};
}

function wrapAgentHandler<TArgs extends unknown[], TResult>(
	access: (event: IpcMainInvokeEvent) => unknown,
	handler: (...args: TArgs) => Promise<TResult> | TResult,
	handlerName: string
): (event: IpcMainInvokeEvent, ...args: TArgs) => Promise<IpcResult<TResult>> {
	return wrapIpcHandler((event, ...args) => {
		access(event);
		return handler(...args);
	}, handlerName);
}

export function normalizeAgentSendRuntimeOptions(options: unknown): AgentRunOptions {
	if (options === undefined || options === null) return {};
	if (!isRecord(options)) throw new Error('Invalid assistant runtime options.');
	const sessionId =
		optionalTrimmedString(options.sessionId) ?? optionalTrimmedString(options.agentRuntime);
	const files = normalizeAgentInputFiles(options.files);
	return {
		...(optionalTrimmedString(options.runId)
			? { runId: optionalTrimmedString(options.runId) }
			: {}),
		...(sessionId ? { sessionId } : {}),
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
			? { contextMode: options.contextMode as AgentContextMode }
			: typeof options.lightContext === 'boolean'
				? { contextMode: options.lightContext ? 'minimal' : 'workspace' }
				: {}),
		...(Array.isArray(options.toolsAllow)
			? {
					toolsAllow: options.toolsAllow.filter(
						(value): value is string => typeof value === 'string'
					),
				}
			: {}),
		...(Array.isArray(options.toolsDeny)
			? {
					toolsDeny: options.toolsDeny.filter(
						(value): value is string => typeof value === 'string'
					),
				}
			: {}),
		...(files ? { files } : {}),
	};
}

export class AgentIpc implements IpcModule<AgentIpcDeps> {
	readonly name = 'agent';

	register({ logger, agent, bots, chats, windows, apps, showRoute }: AgentIpcDeps, eventBus: EventBus): void {
		restoreTrees();
		const renderer = new AgentRenderer(windows, apps);
		const mainAccess = renderer.assert.bind(renderer);
		const workspaceAccess = renderer.assertWorkspace.bind(renderer);
		const chat = (sessionId: unknown): Chats => chats.of(requireUuidSessionId(sessionId));
		const modelChanged = (): void => eventBus.broadcastToWindows(AgentChannels.sessionsChanged);
		const notifier = createNotifier({
			enabled: getNotificationsEnabled,
			title: (signal) =>
				withinWorkspace(signal.workspaceId, () => {
					const scoped = currentWorkspace();
					if (isLocked() || scoped.case || isAnonymous(scoped.sessions, signal.sessionId)) return app.name;
					const title =
						signal.category === 'task'
							? listSchedules().find(
									(schedule) => schedule.id === signal.sessionId || schedule.sessionIds.includes(signal.sessionId)
								)?.name
							: chats.listSessions().find((session) => session.id === signal.sessionId)?.title;
					const workspace = readWorkspaces().find((record) => record.id === signal.workspaceId);
					return [title || app.name, ...(workspace ? [workspace.name] : [])].join(' · ');
				}),
			line: (key) =>
				(
					loadTranslations(getLanguage(), 'main') as unknown as {
						notifications: { run: Record<string, string> };
					}
				).notifications.run[key],
			open: (windowId, sessionId, workspaceId) => {
				if (exists(sessionId)) showRoute?.(`tasks/${sessionId}`, workspaceId);
				else eventBus.sendTo(windowId, AgentChannels.openSession, { sessionId, workspaceId });
			},
			resolve: (sessionId, workspaceId) =>
				resolveStoredSessionId(
					sessionId,
					resolveWorkspace(workspaceId).sessions,
					'main',
					workspaceId
				),
			beside: (window, sessionId) => bots.terminals.programs?.watched(sessionId, window.webContents.id) ?? false,
		});
		// A bot's work that nobody typed and that ended well tells nobody: it is listed under Activity. Failures and questions still do, and
		// so does an answer in a chat from a chat app that did not reach the phone.
		const quiet = (signal: RunSignal): boolean =>
			signal.phase === 'finished' &&
			signal.windowId === undefined &&
			signal.stopReason !== 'error' &&
			signal.stopReason !== 'timeout' &&
			!channelSessions().has(signal.sessionId) &&
			sessionBot(resolveWorkspace(signal.workspaceId).sessions, signal.sessionId) !== undefined;
		chats.onRun = (signal) => {
			if (forwardRun(signal)) notifier.clear(signal.sessionId);
			else if (signal.category !== 'task' && !quiet(signal)) notifier.run(signal);
			// The chat lists show which chats are at work, so they reload when a chat starts and ends.
			// A channel's chat is listed in every workspace, so every window hears of it.
			if (signal.category !== 'main') return;
			if (channelSessions().has(signal.sessionId)) eventBus.broadcastToWindows(AgentChannels.sessionsChanged);
			else sendToWorkspace(signal.workspaceId, AgentChannels.sessionsChanged);
		};
		// A background task tells how it ended from its record, since a run can fail before it has a chat; the task's id then stands for one.
		eventListeners.add((event) => {
			if (event.type !== 'task.finished' && event.type !== 'task.failed') return;
			const id = event.source.slice('task/'.length);
			if (!exists(id)) return;
			const { workspaceId: works = DEFAULT_WORKSPACE, runs } = requireSchedule(id);
			const workspaceId = presentWorkspace(works);
			const session = runs?.[0]?.sessionId;
			notifier.run({
				sessionId: session && existsSync(infoFile(resolveWorkspace(workspaceId).sessions, session)) ? session : id,
				category: 'task',
				workspaceId,
				phase: 'finished',
				stopReason: event.type === 'task.failed' ? 'error' : 'end_turn',
				text: '',
			});
		});
		// What a bot asked to tell the user; only its name in a locked app or a sealed workspace.
		eventListeners.add((event) => {
			if (event.type !== 'bot.notified') return;
			const { name, session, workspaceId, message } = event.payload;
			const hidden = withinWorkspace(workspaceId, () => isLocked() || Boolean(currentWorkspace().case));
			const workspace = readWorkspaces().find((record) => record.id === workspaceId);
			notifier.notice(
				{ sessionId: session, workspaceId },
				hidden ? app.name : [name, ...(workspace ? [workspace.name] : [])].join(' · '),
				hidden
					? (loadTranslations(getLanguage(), 'main') as unknown as { notifications: { run: Record<string, string> } }).notifications.run.notice
					: message
			);
		});
		ipcMain.handle(
			AgentChannels.viewSession,
			wrapIpcHandler((event, sessionId: unknown): void => {
				notifier.view(
					renderer.assert(event).id,
					typeof sessionId === 'string' ? sessionId : null,
					agent.config.workspace.id
				);
			}, AgentChannels.viewSession)
		);
		const exclusionsChanged = (): void => eventBus.broadcastToWindows(WorkspacesChannels.changed);
		const watched = new Map<string, { root: string; left: string; watcher: FSWatcher }>();
		const startWorkspaceWatcher = (root: string): void => {
			const { id } = agent.config.workspace;
			const current = watched.get(id);
			const excluded = excludedFolders(id);
			const left = excluded.join('\n');
			if (current?.root === root && current.left === left) return;
			current?.watcher.close();
			watched.delete(id);
			// ponytail: one native recursive watcher (FSEvents on macOS); chokidar opened a handle per directory and hit EMFILE
			try {
				const watcher = watch(root, { recursive: true }, (type, file) => {
					if (!file || file.split(path.sep).some((part) => part === '.git' || part === 'node_modules')) return;
					if (excluded.some((folder) => isPathWithin(folder, path.join(root, file)))) return;
					const event: WorkspaceChangeEvent = { type, path: file.split(path.sep).join('/') };
					for (const contents of workspaceContents(id))
						if (renderer.seesWorkspace(contents)) contents.send(AgentChannels.workspaceChanged, event);
				}).on('error', () => {
					if (watched.get(id)?.watcher === watcher) watched.delete(id);
				});
				watched.set(id, { root, left, watcher });
			} catch (error) {
				logger.warn('AgentIpc', 'Workspace folder could not be watched', error);
			}
		};

		ipcMain.handle(
			AgentChannels.send,
			wrapIpcHandler(
				async (event, message: string, options?: unknown): Promise<AgentSendResult> => {
					const window = renderer.assert(event);
					const runtimeOptions = normalizeAgentSendRuntimeOptions(options);
					const runId = runtimeOptions.runId ?? randomUUID();
					const workspaceId = isRecord(options)
						? optionalTrimmedString(options.workspaceId)
						: undefined;
					const bot = isRecord(options) ? optionalTrimmedString(options.bot) : undefined;
					let finished: AgentSendResult['finished'];
					const send = async (): Promise<string> => {
						const { sessionId } = runtimeOptions;
						const target = sessionId ? chats.of(sessionId) : agent;
						// A bot's chat may first have to follow the turn its coding agent went on with while the app was closed.
						if (target === bots) await bots.restored;
						if (bot && sessionId && sessionBot(currentWorkspace().sessions, sessionId)?.id !== bot) throw new Error(phrase('botChatGone'));
						if (sessionId && sessionStarter(currentWorkspace().sessions, sessionId) && !bots.asks(sessionId))
							throw new Error(phrase('botWorkReadOnly'));
						return target.send(message, 'main', {
							...runtimeOptions,
							...(target === agent ? { pickModel: true } : {}),
							runId,
							type: 'default',
							windowId: window.id,
							streamEvent: (responseEvent) => {
								if (
									responseEvent.type === 'run_finished' &&
									responseEvent.agentId === 'main' &&
									responseEvent.runId === runId
								)
									finished = responseEvent;
								eventBus.sendTo(window.id, AgentChannels.response, responseEvent);
							},
						});
					};
					const text = await (workspaceId ? withinWorkspace(workspaceId, send) : send());
					return { text, ...(finished ? { finished } : {}) };
				},
				AgentChannels.send
			)
		);

		ipcMain.handle(
			AgentChannels.respondUserInput,
			wrapIpcHandler((event, value: unknown, answers: unknown): boolean => {
				const window = renderer.assert(event);
				return respondUserInput(toUserInputScope(value), toUserInputAnswers(answers), window.id);
			}, AgentChannels.respondUserInput)
		);

		ipcMain.handle(
			AgentChannels.getContextWindow,
			wrapAgentHandler(
				mainAccess,
				async () => {
					const providerId = getProviderId() ?? '';
					const modelId = getModelId() ?? '';
					const contextWindow = await resolveContextWindow(
						getResolvedProvider(providerId),
						modelId
					);
					return { providerId, modelId, contextWindow };
				},
				AgentChannels.getContextWindow
			)
		);

		ipcMain.handle(
			AgentChannels.getPromptInputCapabilities,
			wrapAgentHandler(
				mainAccess,
				(model: unknown) => {
					const route = model as { providerId?: unknown; modelId?: unknown; harness?: unknown } | undefined;
					if (typeof route?.harness === 'string') return harnessPromptCapabilities(route.harness);
					return agent.getPromptInputCapabilities(
						typeof route?.providerId === 'string' && typeof route.modelId === 'string'
							? { providerId: route.providerId, modelId: route.modelId }
							: undefined
					);
				},
				AgentChannels.getPromptInputCapabilities
			)
		);

		ipcMain.handle(
			AgentChannels.cancel,
			wrapIpcHandler((event, value: unknown): boolean => {
				const window = renderer.assert(event);
				const runId = optionalTrimmedString(value);
				if (!runId) throw new Error('Invalid assistant run id.');
				return chats.run(runId)?.cancel(runId, window.id) ?? false;
			}, AgentChannels.cancel)
		);

		ipcMain.handle(
			AgentChannels.followUp,
			wrapIpcHandler((event, value: unknown, followUp: unknown): boolean => {
				const window = renderer.assert(event);
				const runId = optionalTrimmedString(value);
				const { id, text } = (followUp ?? {}) as { id?: unknown; text?: unknown };
				const followUpId = optionalTrimmedString(id);
				const followUpText = typeof text === 'string' ? trimMessage(text) : undefined;
				if (!runId) throw new Error('Invalid assistant run id.');
				if (!followUpId || !followUpText) throw new Error('Invalid follow-up.');
				return chats.run(runId)?.followUp(runId, { id: followUpId, text: followUpText }, window.id) ?? false;
			}, AgentChannels.followUp)
		);

		ipcMain.handle(
			AgentChannels.cancelFollowUp,
			wrapIpcHandler((event, value: unknown, id: unknown): boolean => {
				const window = renderer.assert(event);
				const runId = optionalTrimmedString(value);
				const followUpId = optionalTrimmedString(id);
				if (!runId) throw new Error('Invalid assistant run id.');
				if (!followUpId) throw new Error('Invalid follow-up.');
				return chats.run(runId)?.cancelFollowUp(runId, followUpId, window.id) ?? false;
			}, AgentChannels.cancelFollowUp)
		);

		ipcMain.handle(
			AgentChannels.respondToolPermission,
			wrapIpcHandler((event, value: unknown, decision: unknown): boolean => {
				const window = renderer.assert(event);
				const scope = toToolPermissionScope(value);
				if (!isToolPermissionDecision(decision)) throw new Error('Invalid permission decision.');
				const accepted = respondToolPermission(scope, decision, window.id);
				if (accepted) chats.run(scope.runId)?.answered(scope.runId);
				return accepted;
			}, AgentChannels.respondToolPermission)
		);

		ipcMain.handle(
			AgentChannels.listSessions,
			wrapAgentHandler(
				mainAccess,
				(includeAll: boolean = false, elsewhere: boolean = false) => {
					const channels = channelSessions();
					const titles = new Map(listChannels().map((channel) => [channel.plugin.id, channel.title]));
					const here = currentWorkspace().id;
					const listed = elsewhere
						? listWorkspaces()
								.filter((workspace) => workspace.id !== here && !workspace.sealed && !workspace.missing)
								.flatMap((workspace) =>
									withinWorkspace(workspace.id, () => [...agent.listSessions('all'), ...bots.listSessions()])
										.filter((session) => channels.has(session.id))
										.map((session) => ({ ...session, workspace: workspace.id }))
								)
						: includeAll
							? chats.listSessions()
							: // The chats of a channel added to a chat app are its bot's.
								[...agent.listSessions(), ...bots.listSessions().filter((session) => channels.has(session.id))];
					return listed.map((session) => {
						const id = channels.get(session.id)?.id;
						if (!id) return session;
						// A chat app can have several channels, so the account tells them apart.
						const { plugin = id, account } = channelRecord(id);
						const title = titles.get(plugin) ?? plugin;
						return { ...session, channel: account ? `${title} ${account}` : title, channelId: id, ...(account ? { account } : {}) };
					});
				},
				AgentChannels.listSessions
			)
		);

		ipcMain.handle(
			AgentChannels.getSpendReport,
			wrapAgentHandler(
				mainAccess,
				() => readSpendReport(agent.config.workspace.sessions, chats.listSessions()),
				AgentChannels.getSpendReport
			)
		);

		ipcMain.handle(
			AgentChannels.getSpendSummary,
			wrapAgentHandler(
				mainAccess,
				async () => {
					const sessions = chats.listSessions();
					return summary(
						await readUsageEvents(
							agent.config.workspace.sessions,
							sessions.map((session) => session.id)
						),
						new Map(sessions.map((session) => [session.id, session.title]))
					);
				},
				AgentChannels.getSpendSummary
			)
		);

		ipcMain.handle(
			AgentChannels.getCredits,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown) =>
					credits(await readUsageEvents(agent.config.workspace.sessions, [requireUuidSessionId(sessionId)])),
				AgentChannels.getCredits
			)
		);

		ipcMain.handle(
			AgentChannels.getFolder,
			wrapAgentHandler(mainAccess, (sessionId: unknown) => sessionFolder(String(sessionId)), AgentChannels.getFolder)
		);

		ipcMain.handle(
			AgentChannels.openFolder,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown): Promise<void> => {
					const folder = sessionFolder(String(sessionId));
					if (folder) await openFolder(folder);
				},
				AgentChannels.openFolder
			)
		);

		ipcMain.handle(
			AgentChannels.getRepository,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown) => {
					const folder = sessionFolder(String(sessionId));
					return folder ? gitState(folder) : undefined;
				},
				AgentChannels.getRepository
			)
		);

		ipcMain.handle(
			AgentChannels.getPullRequest,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown) => {
					const folder = sessionFolder(String(sessionId));
					return folder ? pullRequest(folder) : undefined;
				},
				AgentChannels.getPullRequest
			)
		);

		ipcMain.handle(
			AgentChannels.startWorktree,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, branch: unknown) => startTree(requireUuidSessionId(sessionId), String(branch)),
				AgentChannels.startWorktree
			)
		);

		const repositoryFolder = (sessionId: unknown): string => {
			const folder = sessionFolder(requireUuidSessionId(sessionId));
			if (!folder) throw new Error(phrase('worktreeNoRepository'));
			return folder;
		};
		const terminalFolders = (): string[] => {
			const { sessions } = currentWorkspace();
			return bots.terminals
				.atWork()
				.flatMap((session) => withinWorkspace(sessionWorkspace(sessions, session), () => sessionFolder(session)) ?? []);
		};

		ipcMain.handle(
			AgentChannels.switchBranch,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown, branch: unknown): Promise<void> => {
					await switchBranch(repositoryFolder(sessionId), String(branch).trim(), terminalFolders());
				},
				AgentChannels.switchBranch
			)
		);

		ipcMain.handle(
			AgentChannels.stageFiles,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown, staged: unknown, paths?: unknown): Promise<void> => {
					if (paths !== undefined && !(Array.isArray(paths) && paths.length > 0)) throw new Error('Invalid files.');
					await stageFiles(repositoryFolder(sessionId), paths?.map(String), staged === true);
				},
				AgentChannels.stageFiles
			)
		);

		ipcMain.handle(
			AgentChannels.commitFiles,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown, message: unknown): Promise<void> => commitFiles(repositoryFolder(sessionId), String(message).trim()),
				AgentChannels.commitFiles
			)
		);

		ipcMain.handle(
			AgentChannels.fetchBranch,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown): Promise<void> => {
					await fetchBranch(repositoryFolder(sessionId));
				},
				AgentChannels.fetchBranch
			)
		);

		ipcMain.handle(
			AgentChannels.pullBranch,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown): Promise<void> => pullBranch(repositoryFolder(sessionId), terminalFolders()),
				AgentChannels.pullBranch
			)
		);

		ipcMain.handle(
			AgentChannels.pushBranch,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown): Promise<void> => pushBranch(repositoryFolder(sessionId)),
				AgentChannels.pushBranch
			)
		);

		ipcMain.handle(
			AgentChannels.getRunInsights,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, run: unknown) => {
					const selector = typeof run === 'number' ? run : optionalTrimmedString(run);
					if (!selector || (typeof selector === 'number' && (!Number.isSafeInteger(selector) || selector < 0)))
						throw new Error('Invalid assistant run identifier.');
					return readRunInsights(agent.config.workspace.sessions, requireUuidSessionId(sessionId), selector);
				},
				AgentChannels.getRunInsights
			)
		);

		ipcMain.handle(
			AgentChannels.searchSessions,
			wrapAgentHandler(
				mainAccess,
				(query: unknown) =>
					searchSessions(
						agent.config.workspace.sessions,
						typeof query === 'string' ? query : '',
						agent.config.workspace.id
					),
				AgentChannels.searchSessions
			)
		);

		ipcMain.handle(
			AgentChannels.openSessionsFolder,
			wrapAgentHandler(
				mainAccess,
				async (): Promise<void> => {
					const root = agent.config.workspace.sessions;
					await fs.mkdir(root, { recursive: true });
					const error = await shell.openPath(root);
					if (error) throw new Error(error);
				},
				AgentChannels.openSessionsFolder
			)
		);

		ipcMain.handle(
			AgentChannels.openSessionFolder,
			wrapAgentHandler(
				mainAccess,
				async (sessionId: unknown): Promise<void> => {
					const root = agent.config.workspace.sessions;
					const target = sessionPath(root, requireUuidSessionId(sessionId));
					const error = await shell.openPath(target);
					if (error) throw new Error(error);
				},
				AgentChannels.openSessionFolder
			)
		);

		ipcMain.handle(
			AgentChannels.renameSession,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, title: unknown): Promise<void> => {
					const normalizedTitle = optionalTrimmedString(title);
					if (!normalizedTitle || normalizedTitle.length > CHAT_TITLE_MAX)
						throw new Error(phrase('chatTitleLength', { CHAT_TITLE_MAX }));
					return chat(sessionId).renameSession(requireUuidSessionId(sessionId), normalizedTitle);
				},
				AgentChannels.renameSession
			)
		);

		ipcMain.handle(
			AgentChannels.pinSession,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, pinned: unknown): Promise<void> =>
					chat(sessionId).pinSession(requireUuidSessionId(sessionId), pinned === true),
				AgentChannels.pinSession
			)
		);

		ipcMain.handle(
			AgentChannels.getSessionModel,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown) => chat(sessionId).shownModel(requireUuidSessionId(sessionId)),
				AgentChannels.getSessionModel
			)
		);

		ipcMain.handle(
			AgentChannels.setSessionModel,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, model: unknown): boolean => {
					const route = model as { providerId?: unknown; modelId?: unknown; harness?: unknown } | null;
					// A coding agent in place of a model, for the one chat; in the main agent's also for the chats it starts from now on.
					const harness = chatHarness(route?.harness);
					if (harness) {
						const id = requireUuidSessionId(sessionId);
						if (!codingHarnesses().some(({ info }) => info.id === harness.id)) throw new Error('Invalid chat model.');
						if (chat(sessionId) === bots) bots.setSessionHarness(id, harness);
						else if (!agent.setSessionHarness(id, harness)) throw new Error('Invalid chat model.');
						modelChanged();
						return true;
					}
					if (
						typeof route?.providerId !== 'string' ||
						!route.providerId.trim() ||
						typeof route.modelId !== 'string' ||
						!route.modelId.trim()
					)
						throw new Error('Invalid chat model.');
					const picked = { providerId: route.providerId.trim(), modelId: route.modelId.trim() };
					const target = chat(sessionId);
					const saved = target.setSessionModel(requireUuidSessionId(sessionId), picked);
					if (target !== agent) {
						// A bot's chat may have been on a coding agent, which the prompt of every window then still shows.
						if (saved) modelChanged();
						return saved;
					}
					setDefaultModel(picked);
					modelChanged();
					return true;
				},
				AgentChannels.setSessionModel
			)
		);

		ipcMain.handle(
			AgentChannels.moveSession,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, workspaceId: unknown): Promise<void> =>
					chat(sessionId).moveSession(requireUuidSessionId(sessionId), String(workspaceId)),
				AgentChannels.moveSession
			)
		);

		ipcMain.handle(
			AgentChannels.categorizeSession,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, category: unknown): Promise<void> =>
					chat(sessionId).categorizeSession(requireUuidSessionId(sessionId), optionalTrimmedString(category) ?? null),
				AgentChannels.categorizeSession
			)
		);

		ipcMain.handle(
			AgentChannels.getCategories,
			wrapAgentHandler(
				mainAccess,
				(workspaceId: unknown): Promise<ChatCategories | null> => {
					const workspace = optionalTrimmedString(workspaceId)
						? resolveWorkspace(String(workspaceId))
						: currentWorkspace();
					return Promise.resolve(readCategories(workspace.sessions, workspace.id));
				},
				AgentChannels.getCategories
			)
		);

		ipcMain.handle(
			AgentChannels.setCategories,
			wrapAgentHandler(
				mainAccess,
				(categories: unknown, workspaceId: unknown): Promise<void> => {
					const workspace = optionalTrimmedString(workspaceId)
						? resolveWorkspace(String(workspaceId))
						: currentWorkspace();
					const before = JSON.stringify(readCategories(workspace.sessions, workspace.id));
					writeCategories(workspace.sessions, workspace.id, categories as ChatCategories);
					if (JSON.stringify(readCategories(workspace.sessions, workspace.id)) !== before)
						sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
					return Promise.resolve();
				},
				AgentChannels.setCategories
			)
		);

		ipcMain.handle(
			AgentChannels.archiveSession,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, archived: unknown): Promise<void> =>
					chat(sessionId).archiveSession(requireUuidSessionId(sessionId), archived === true).then(relist),
				AgentChannels.archiveSession
			)
		);

		ipcMain.handle(
			AgentChannels.lastMessages,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown) => {
					return chat(sessionId).getLastMessages(requireUuidSessionId(sessionId));
				},
				AgentChannels.lastMessages
			)
		);

		ipcMain.handle(
			AgentChannels.sessionSnapshot,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown) => {
					return chat(sessionId).getSessionSnapshot(requireUuidSessionId(sessionId), true);
				},
				AgentChannels.sessionSnapshot
			)
		);

		ipcMain.handle(
			AgentChannels.compactSession,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown) => chat(sessionId).compactSession(requireUuidSessionId(sessionId)),
				AgentChannels.compactSession
			)
		);

		ipcMain.handle(
			AgentChannels.editUserMessage,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, userOffsetFromEnd: unknown, content: unknown): Promise<boolean> => {
					if (!Number.isSafeInteger(userOffsetFromEnd) || Number(userOffsetFromEnd) < 0)
						throw new Error('Invalid user message offset.');
					const normalizedContent = typeof content === 'string' ? trimMessage(content) : undefined;
					if (content !== undefined && !normalizedContent)
						throw new Error('Invalid user message content.');
					return chat(sessionId).editUserMessage(
						requireUuidSessionId(sessionId),
						Number(userOffsetFromEnd),
						normalizedContent
					);
				},
				AgentChannels.editUserMessage
			)
		);

		ipcMain.handle(
			AgentChannels.rateMessage,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown, runId: unknown, rating: unknown): Promise<boolean> => {
					const normalizedRunId = optionalTrimmedString(runId);
					if (!normalizedRunId) throw new Error('Invalid run id.');
					if (rating !== null && rating !== 'good' && rating !== 'bad') throw new Error('Invalid rating.');
					return chat(sessionId).rateMessage(requireUuidSessionId(sessionId), normalizedRunId, rating);
				},
				AgentChannels.rateMessage
			)
		);

		ipcMain.handle(
			AgentChannels.clearMessages,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown): Promise<void> => {
					return chats.clearMessages(requireUuidSessionId(sessionId));
				},
				AgentChannels.clearMessages
			)
		);

		ipcMain.handle(
			AgentChannels.deleteSession,
			wrapAgentHandler(
				mainAccess,
				(sessionId: unknown): Promise<void> => {
					return chats.deleteSession(requireUuidSessionId(sessionId));
				},
				AgentChannels.deleteSession
			)
		);

		ipcMain.handle(
			AgentChannels.getWorkspaceLocation,
			wrapAgentHandler(
				workspaceAccess,
				(): string => {
					const root = workspacePath(agent.config);
					startWorkspaceWatcher(root);
					return root;
				},
				AgentChannels.getWorkspaceLocation
			)
		);

		ipcMain.handle(
			AgentChannels.listWorkspaceFiles,
			wrapAgentHandler(
				workspaceAccess,
				(bot: unknown): Promise<WorkspaceTreeEntry[]> => {
					const found = typeof bot === 'string' ? listBots().find((entry) => entry.id === bot) : undefined;
					if (found) {
						const workspace = found.workspace ?? DEFAULT_WORKSPACE;
						return readWorkspaceTree(found.folder ?? resolveWorkspace(workspace).files, excludedFolders(workspace));
					}
					const root = workspacePath(agent.config);
					startWorkspaceWatcher(root);
					return readWorkspaceTree(root, excludedFolders(agent.config.workspace.id));
				},
				AgentChannels.listWorkspaceFiles
			)
		);

		ipcMain.handle(
			AgentChannels.readWorkspaceFile,
			wrapAgentHandler(
				workspaceAccess,
				async (filePath: unknown, workspaceId: unknown): Promise<string> => {
					const normalizedFilePath = optionalPath(filePath);
					if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
					return withinWorkspace(optionalTrimmedString(workspaceId) ?? currentWorkspace().id, () =>
						readWorkspaceTextFile(workspacePath(agent.config), normalizedFilePath)
					);
				},
				AgentChannels.readWorkspaceFile
			)
		);

		ipcMain.handle(
			AgentChannels.readPromptFile,
			wrapAgentHandler(
				mainAccess,
				async (filePath: unknown): Promise<Uint8Array> => {
					if (typeof filePath !== 'string' || !path.isAbsolute(filePath))
						throw new Error('Invalid prompt file path.');
					if (!readable(filePath, [currentWorkspace().library, workspacePath(agent.config), attachmentsFolder()]))
						throw new Error(phrase('fileNotPicked'));
					const stats = await fs.stat(filePath);
					if (!stats.isFile()) throw new Error(phrase('attachmentNotFile'));
					const data = await fs.readFile(filePath);
					return new Uint8Array(staged(filePath) ? unseal(data) : data);
				},
				AgentChannels.readPromptFile
			)
		);

		ipcMain.handle(
			AgentChannels.savePromptFile,
			wrapAgentHandler(
				mainAccess,
				(name: unknown, data: unknown, sessionId: unknown): Promise<string> => {
					if (typeof name !== 'string' || !(data instanceof Uint8Array) || typeof sessionId !== 'string')
						throw new Error('Invalid prompt file.');
					return saveAttachment(name, data, sessionId);
				},
				AgentChannels.savePromptFile
			)
		);

		ipcMain.handle(
			AgentChannels.dropPromptFile,
			wrapAgentHandler(
				mainAccess,
				(filePath: unknown): Promise<void> => {
					if (typeof filePath !== 'string' || !path.isAbsolute(filePath))
						throw new Error('Invalid prompt file path.');
					return dropAttachment(filePath);
				},
				AgentChannels.dropPromptFile
			)
		);

		ipcMain.on(AgentChannels.pickPromptFile, (event, filePath: unknown) => {
			try {
				mainAccess(event as unknown as IpcMainInvokeEvent);
				if (typeof filePath === 'string' && path.isAbsolute(filePath)) pickFile(filePath);
			} catch (error) {
				logger.warn('AgentIpc', 'Rejected picked prompt file', error);
			}
		});

		ipcMain.on(AgentChannels.holdPromptFiles, (event, drafts: unknown, anonymous: unknown) => {
			try {
				mainAccess(event as unknown as IpcMainInvokeEvent);
				const files = z.record(z.string(), z.array(z.string()));
				const { id } = event.sender;
				if (!held.anonymous.has(id)) event.sender.once('destroyed', () => held.anonymous.delete(id));
				held.anonymous.set(id, files.parse(anonymous));
				holdFiles(files.parse(drafts));
			} catch (error) {
				logger.warn('AgentIpc', 'Rejected held prompt files', error);
			}
		});

		ipcMain.handle(
			AgentChannels.readWorkspaceAsset,
			wrapAgentHandler(
				workspaceAccess,
				async (filePath: unknown): Promise<WorkspaceAsset> => {
					const normalizedFilePath = optionalPath(filePath);
					if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
					return readWorkspaceAsset(workspacePath(agent.config), normalizedFilePath);
				},
				AgentChannels.readWorkspaceAsset
			)
		);

		let written: Promise<void> = Promise.resolve();
		ipcMain.handle(
			AgentChannels.writeWorkspaceFile,
			wrapAgentHandler(
				workspaceAccess,
				async (filePath: unknown, content: unknown, workspaceId: unknown): Promise<void> => {
					const normalizedFilePath = optionalPath(filePath);
					if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
					if (typeof content !== 'string') throw new Error('Invalid workspace file content.');
					written = withinWorkspace(optionalTrimmedString(workspaceId) ?? currentWorkspace().id, () =>
						writeWorkspaceFile(workspacePath(agent.config), normalizedFilePath, content)
					);
					await written;
				},
				AgentChannels.writeWorkspaceFile
			)
		);

		// The page waits for the answer while it closes, as anything it sends without waiting can be cut off by a quit.
		// A quit has dropped the window contexts by then, so this checks the sender without them.
		ipcMain.on(
			AgentChannels.leaveWorkspaceFile,
			(event, filePath: unknown, content: unknown, expected: unknown, workspaceId: unknown) => {
				const leave = async (): Promise<void> => {
					if (
						event.senderFrame !== event.sender.mainFrame ||
						!isAppRendererPage(event.senderFrame?.url) ||
						!renderer.seesWorkspace(event.sender)
					) {
						throw new Error('Workspace IPC is unavailable to this renderer.');
					}
					const normalizedFilePath = optionalPath(filePath);
					if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
					if (typeof content !== 'string') throw new Error('Invalid workspace file content.');
					await written.catch(() => undefined);
					await withinWorkspace(optionalTrimmedString(workspaceId) ?? currentWorkspace().id, async () => {
						const root = workspacePath(agent.config);
						if ((await readWorkspaceTextFile(root, normalizedFilePath)) !== expected) {
							throw new Error('The file changed on disk.');
						}
						await writeWorkspaceFile(root, normalizedFilePath, content);
					});
				};
				void leave().then(
					() => {
						event.returnValue = true;
					},
					(error: unknown) => {
						event.returnValue = false;
						logger.warn('AgentIpc', 'Workspace file not saved on leaving', error);
					}
				);
			}
		);

		ipcMain.handle(
			AgentChannels.writeWorkspaceMarkdown,
			wrapAgentHandler(
				workspaceAccess,
				async (filePath: unknown, content: unknown): Promise<void> => {
					const normalizedFilePath = optionalPath(filePath);
					if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
					if (typeof content !== 'string') throw new Error('Invalid workspace file content.');
					await writeWorkspaceMarkdown(workspacePath(agent.config), normalizedFilePath, content);
				},
				AgentChannels.writeWorkspaceMarkdown
			)
		);

		ipcMain.handle(
			AgentChannels.importWorkspaceAsset,
			wrapAgentHandler(
				workspaceAccess,
				async (documentPath: unknown, name: unknown, data: unknown): Promise<string> => {
					const normalizedDocumentPath = optionalPath(documentPath);
					if (!normalizedDocumentPath) throw new Error('Invalid workspace file path.');
					const normalizedName = optionalTrimmedString(name);
					if (!normalizedName) throw new Error('Invalid workspace file name.');
					if (!(data instanceof Uint8Array)) throw new Error('Invalid workspace asset data.');
					return importWorkspaceAsset(
						workspacePath(agent.config),
						normalizedDocumentPath,
						normalizedName,
						data
					);
				},
				AgentChannels.importWorkspaceAsset
			)
		);

		ipcMain.handle(
			AgentChannels.cleanWorkspaceAssets,
			wrapAgentHandler(
				workspaceAccess,
				async (documentPath: unknown): Promise<number> => {
					const normalizedDocumentPath = optionalPath(documentPath);
					if (!normalizedDocumentPath) throw new Error('Invalid workspace file path.');
					return cleanWorkspaceAssets(
						workspacePath(agent.config),
						normalizedDocumentPath,
						(filePath) => shell.trashItem(filePath)
					);
				},
				AgentChannels.cleanWorkspaceAssets
			)
		);

		ipcMain.handle(
			AgentChannels.createWorkspaceFile,
			wrapAgentHandler(
				workspaceAccess,
				async (parentPath: unknown, name: unknown): Promise<string> => {
					if (typeof parentPath !== 'string') throw new Error('Invalid workspace parent path.');
					const normalizedName = optionalTrimmedString(name);
					if (!normalizedName) throw new Error('Invalid workspace file name.');
					return createWorkspaceEntry(
						workspacePath(agent.config),
						parentPath,
						normalizedName,
						'file'
					);
				},
				AgentChannels.createWorkspaceFile
			)
		);

		ipcMain.handle(
			AgentChannels.createWorkspaceDirectory,
			wrapAgentHandler(
				workspaceAccess,
				async (parentPath: unknown, name: unknown): Promise<string> => {
					if (typeof parentPath !== 'string') throw new Error('Invalid workspace parent path.');
					const normalizedName = optionalTrimmedString(name);
					if (!normalizedName) throw new Error('Invalid workspace folder name.');
					return createWorkspaceEntry(
						workspacePath(agent.config),
						parentPath,
						normalizedName,
						'directory'
					);
				},
				AgentChannels.createWorkspaceDirectory
			)
		);

		ipcMain.handle(
			AgentChannels.duplicateWorkspaceFile,
			wrapAgentHandler(
				workspaceAccess,
				async (filePath: unknown): Promise<string> => {
					const normalizedFilePath = optionalPath(filePath);
					if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
					return duplicateWorkspaceFile(workspacePath(agent.config), normalizedFilePath);
				},
				AgentChannels.duplicateWorkspaceFile
			)
		);

		ipcMain.handle(
			AgentChannels.archiveWorkspaceEntry,
			wrapAgentHandler(
				workspaceAccess,
				async (entryPath: unknown, action: unknown): Promise<string> => {
					const normalizedEntryPath = optionalPath(entryPath);
					if (!normalizedEntryPath) throw new Error('Invalid workspace file path.');
					const { archiveWorkspaceEntry } = await import('./archive');
					if (action === 'export-downloads' || action === 'export-choose') {
						let exportDirectory = app.getPath('downloads');
						if (action === 'export-choose') {
							const window = BrowserWindow.getFocusedWindow();
							const options = {
								defaultPath: exportDirectory,
								properties: ['openDirectory' as const, 'createDirectory' as const],
							};
							const result = await (window
								? dialog.showOpenDialog(window, options)
								: dialog.showOpenDialog(options));
							if (result.canceled) return '';
							exportDirectory = result.filePaths[0];
						}
						if ([resolveWorkspace(DEFAULT_WORKSPACE).files, ...readWorkspaces().map((record) => record.folder)].some((folder) => samePathOrWithin(exportDirectory, folder)))
							checkHolds(agent.config.workspace.id, workspacePath(agent.config), normalizedEntryPath, 'copyExcluded');
						const destination = await archiveWorkspaceEntry(workspacePath(agent.config), normalizedEntryPath, 'compress', exportDirectory);
						shell.showItemInFolder(destination);
						return destination;
					}
					if (action !== 'compress' && action !== 'extract') {
						throw new Error('Invalid workspace archive action.');
					}
					if (action === 'compress') checkHolds(agent.config.workspace.id, workspacePath(agent.config), normalizedEntryPath, 'copyExcluded');
					return archiveWorkspaceEntry(workspacePath(agent.config), normalizedEntryPath, action);
				},
				AgentChannels.archiveWorkspaceEntry
			)
		);

		ipcMain.handle(
			AgentChannels.importWorkspaceEntries,
			wrapAgentHandler(
				workspaceAccess,
				async (destinationDirectoryPath: unknown, sourcePaths?: unknown): Promise<string[]> => {
					if (typeof destinationDirectoryPath !== 'string') {
						throw new Error('Invalid workspace destination path.');
					}
					if (sourcePaths !== undefined) {
						if (!Array.isArray(sourcePaths) || !sourcePaths.every((source) => typeof source === 'string')) {
							throw new Error('Invalid import source paths.');
						}
						return copyIntoWorkspace(
							workspacePath(agent.config),
							destinationDirectoryPath,
							sourcePaths
						);
					}
					const window = BrowserWindow.getFocusedWindow();
					const options: Electron.OpenDialogOptions = {
						properties: ['openFile', 'openDirectory', 'multiSelections'],
					};
					const result = await (window
						? dialog.showOpenDialog(window, options)
						: dialog.showOpenDialog(options));
					if (result.canceled) return [];
					return copyIntoWorkspace(
						workspacePath(agent.config),
						destinationDirectoryPath,
						result.filePaths
					);
				},
				AgentChannels.importWorkspaceEntries
			)
		);

		ipcMain.handle(
			AgentChannels.transferWorkspaceEntry,
			wrapAgentHandler(
				workspaceAccess,
				async (sourcePath: unknown, workspaceId: unknown, mode: unknown, collision?: unknown): Promise<'done' | 'exists'> => {
					const normalizedSourcePath = optionalPath(sourcePath);
					if (!normalizedSourcePath) throw new Error('Invalid workspace source path.');
					if (mode !== 'move' && mode !== 'copy') throw new Error('Invalid workspace transfer mode.');
					if (collision !== undefined && collision !== 'keep' && collision !== 'replace') {
						throw new Error('Invalid workspace transfer collision choice.');
					}
					const target = resolveWorkspace(String(workspaceId));
					if (target.id === agent.config.workspace.id) throw new Error(phrase('otherWorkspace'));
					if (!existsSync(target.files)) throw new Error(phrase('workspaceFolderGone'));
					checkHolds(agent.config.workspace.id, workspacePath(agent.config), normalizedSourcePath, 'copyExcluded');
					if (collision === 'replace') checkHolds(target.id, target.files, path.basename(normalizedSourcePath), 'replaceExcluded');
					return transferWorkspaceEntry(workspacePath(agent.config), normalizedSourcePath, target.files, mode, collision);
				},
				AgentChannels.transferWorkspaceEntry
			)
		);

		ipcMain.handle(
			AgentChannels.moveWorkspaceEntry,
			wrapAgentHandler(
				workspaceAccess,
				async (sourcePath: unknown, destinationDirectoryPath: unknown): Promise<string> => {
					const normalizedSourcePath = optionalPath(sourcePath);
					if (!normalizedSourcePath) throw new Error('Invalid workspace source path.');
					if (typeof destinationDirectoryPath !== 'string') {
						throw new Error('Invalid workspace destination path.');
					}
					return follow(
						agent.config.workspace,
						normalizedSourcePath,
						destinationDirectoryPath,
						() => moveWorkspaceEntry(workspacePath(agent.config), normalizedSourcePath, destinationDirectoryPath),
						exclusionsChanged
					);
				},
				AgentChannels.moveWorkspaceEntry
			)
		);

		ipcMain.handle(
			AgentChannels.deleteWorkspaceFile,
			wrapAgentHandler(
				workspaceAccess,
				async (filePath: unknown): Promise<void> => {
					const normalizedFilePath = optionalPath(filePath);
					if (!normalizedFilePath) throw new Error('Invalid workspace file path.');
					await deleteWorkspaceFile(workspacePath(agent.config), normalizedFilePath);
				},
				AgentChannels.deleteWorkspaceFile
			)
		);

		ipcMain.handle(
			AgentChannels.renameWorkspaceEntry,
			wrapAgentHandler(
				workspaceAccess,
				async (sourcePath: unknown, name: unknown): Promise<string> => {
					const normalizedSourcePath = optionalPath(sourcePath);
					if (!normalizedSourcePath) throw new Error('Invalid workspace source path.');
					const normalizedName = optionalTrimmedString(name);
					if (!normalizedName) throw new Error('Invalid workspace entry name.');
					return follow(
						agent.config.workspace,
						normalizedSourcePath,
						normalizedName,
						() => renameWorkspaceEntry(workspacePath(agent.config), normalizedSourcePath, normalizedName),
						exclusionsChanged
					);
				},
				AgentChannels.renameWorkspaceEntry
			)
		);

		ipcMain.handle(
			AgentChannels.revealWorkspaceEntry,
			wrapAgentHandler(
				workspaceAccess,
				async (entryPath: unknown): Promise<void> => {
					const normalizedEntryPath = optionalPath(entryPath);
					if (!normalizedEntryPath) throw new Error('Invalid workspace entry path.');
					await revealWorkspaceEntry(workspacePath(agent.config), normalizedEntryPath);
				},
				AgentChannels.revealWorkspaceEntry
			)
		);

		ipcMain.handle(
			AgentChannels.deleteWorkspaceDirectory,
			wrapAgentHandler(
				workspaceAccess,
				async (directoryPath: unknown): Promise<void> => {
					const normalizedDirectoryPath = optionalPath(directoryPath);
					if (!normalizedDirectoryPath) throw new Error('Invalid workspace folder path.');
					checkHolds(agent.config.workspace.id, workspacePath(agent.config), normalizedDirectoryPath, 'deleteExcluded');
					await deleteWorkspaceDirectory(workspacePath(agent.config), normalizedDirectoryPath);
				},
				AgentChannels.deleteWorkspaceDirectory
			)
		);

		ipcMain.handle(
			AgentChannels.getProvider,
			wrapAgentHandler(
				mainAccess,
				(): PublicProvider | undefined => {
					const providerId = getProviderId();
					return providerId ? toPublicProvider(providerId) : undefined;
				},
				AgentChannels.getProvider
			)
		);

		ipcMain.handle(
			AgentChannels.setProvider,
			wrapAgentHandler(
				mainAccess,
				(provider: PublicProvider): boolean => {
					if (!provider.id) return false;
					setProviderId(provider.id);
					return true;
				},
				AgentChannels.setProvider
			)
		);

		ipcMain.handle(
			AgentChannels.getModelId,
			wrapAgentHandler(
				mainAccess,
				(): string | undefined => {
					return getModelId();
				},
				AgentChannels.getModelId
			)
		);

		ipcMain.handle(
			AgentChannels.setModelId,
			wrapAgentHandler(
				mainAccess,
				(modelId: string): boolean => {
					const trimmed = modelId.trim();
					if (!trimmed) return false;
					setModelId(trimmed);
					modelChanged();
					return true;
				},
				AgentChannels.setModelId
			)
		);

		ipcMain.handle(
			AgentChannels.getModelOptions,
			wrapAgentHandler(mainAccess, () => getModelOptions(), AgentChannels.getModelOptions)
		);
		ipcMain.handle(
			AgentChannels.getModelScope,
			wrapAgentHandler(
				mainAccess,
				() => ({ overridden: isModelOverridden() }),
				AgentChannels.getModelScope
			)
		);
		ipcMain.handle(
			AgentChannels.clearModel,
			wrapAgentHandler(
				mainAccess,
				() => {
					clearModelOverride();
					modelChanged();
				},
				AgentChannels.clearModel
			)
		);
		ipcMain.handle(
			AgentChannels.setModelOptions,
			wrapAgentHandler(
				mainAccess,
				(options: unknown) => {
					if (!isRecord(options)) throw new Error('Invalid model options.');
					setModelOptions(options);
					return getModelOptions();
				},
				AgentChannels.setModelOptions
			)
		);
		ipcMain.handle(
			AgentChannels.getRunBudget,
			wrapAgentHandler(mainAccess, getRunBudget, AgentChannels.getRunBudget)
		);
		ipcMain.handle(
			AgentChannels.setRunBudget,
			wrapAgentHandler(mainAccess, setRunBudget, AgentChannels.setRunBudget)
		);
		ipcMain.handle(
			AgentChannels.getCompactModel,
			wrapAgentHandler(
				mainAccess,
				() =>
					getCompactModel() ?? {
						providerId: '',
						modelId: '',
						options: {},
					},
				AgentChannels.getCompactModel
			)
		);
		ipcMain.handle(
			AgentChannels.setCompactModel,
			wrapAgentHandler(
				mainAccess,
				(settings: unknown) => setCompactModel(toAgentMediaModelSettings(settings)),
				AgentChannels.setCompactModel
			)
		);
		ipcMain.handle(
			AgentChannels.getSubagentModel,
			wrapAgentHandler(
				mainAccess,
				() =>
					getSubagentModel() ?? {
						providerId: '',
						modelId: '',
						options: {},
					},
				AgentChannels.getSubagentModel
			)
		);
		ipcMain.handle(
			AgentChannels.setSubagentModel,
			wrapAgentHandler(
				mainAccess,
				(settings: unknown) => setSubagentModel(toAgentMediaModelSettings(settings)),
				AgentChannels.setSubagentModel
			)
		);

		ipcMain.handle(
			AgentChannels.getToolModel,
			wrapAgentHandler(
				mainAccess,
				(kind: unknown, profileId: unknown = 'chat') =>
					getToolModel(toToolModelKind(kind), toToolProfileId(profileId)),
				AgentChannels.getToolModel
			)
		);
		ipcMain.handle(
			AgentChannels.setToolModel,
			wrapAgentHandler(
				mainAccess,
				(kind: unknown, settings: unknown, profileId: unknown = 'chat') => {
					const toolKind = toToolModelKind(kind);
					const toolProfileId = toToolProfileId(profileId);
					const next = toAgentMediaModelSettings(settings);
					setToolModel(toolKind, next, toolProfileId);
					return getToolModel(toolKind, toolProfileId);
				},
				AgentChannels.setToolModel
			)
		);

		ipcMain.handle(
			AgentChannels.getToolProfile,
			wrapAgentHandler(
				mainAccess,
				(profileId: unknown) => {
					const id = toToolProfileId(profileId);
					const profile = getToolProfile(id);
					return {
						...profile,
						tools: {
							...Object.fromEntries(
								[...AGENT_RUNTIME_TOOL_IDS, ...modelTools().map((tool) => tool.id)]
									.filter((toolId) => isAgentToolConfigurable({ kind: 'builtin', id: toolId }))
									.map((toolId) => [
										toolId,
										getToolConfiguration(
											id,
											{ kind: 'builtin', id: toolId },
											capabilityScope(builtinCapability(toolId, {}))
										),
									])
							),
							...profile.tools,
						},
					};
				},
				AgentChannels.getToolProfile
			)
		);

		ipcMain.handle(
			AgentChannels.setToolProfileTool,
			wrapAgentHandler(
				mainAccess,
				(profileId: unknown, tool: unknown, settings: unknown) =>
					setToolProfileTool(
						toToolProfileId(profileId),
						toToolReference(tool),
						toToolConfiguration(settings)
					),
				AgentChannels.setToolProfileTool
			)
		);

		ipcMain.handle(
			AgentChannels.policyGet,
			wrapAgentHandler(
				mainAccess,
				(): PermissionsView => permissionsView(getPermissions()),
				AgentChannels.policyGet
			)
		);

		ipcMain.handle(
			AgentChannels.policySet,
			wrapAgentHandler(
				mainAccess,
				async (value: unknown): Promise<PermissionsView> => {
					const permissions = setPermissions(toPermissions(value));
					if (process.platform === 'win32') await agent.sandbox.invalidate();
					return permissionsView(permissions);
				},
				AgentChannels.policySet
			)
		);

		ipcMain.handle(
			AgentChannels.policyReset,
			wrapAgentHandler(
				mainAccess,
				async (): Promise<PermissionsView> => {
					const permissions = resetPermissions();
					if (process.platform === 'win32') await agent.sandbox.invalidate();
					return permissionsView(permissions);
				},
				AgentChannels.policyReset
			)
		);

		ipcMain.handle(
			AgentChannels.policyGrants,
			wrapAgentHandler(mainAccess, toolGrants, AgentChannels.policyGrants)
		);

		ipcMain.handle(
			AgentChannels.policyRevoke,
			wrapAgentHandler(
				mainAccess,
				(profileId: unknown) => {
					revokeAgentProfileGrants(toToolProfileId(profileId));
					return toolGrants();
				},
				AgentChannels.policyRevoke
			)
		);

		ipcMain.handle(
			AgentChannels.policyUses,
			wrapAgentHandler(mainAccess, () => readUses(), AgentChannels.policyUses)
		);

		ipcMain.handle(
			AgentChannels.policyPickDirectory,
			wrapAgentHandler(
				mainAccess,
				async (): Promise<string | undefined> => {
					const window = BrowserWindow.getFocusedWindow();
					const options = {
						defaultPath: workspacePath(agent.config),
						properties: ['openDirectory' as const],
					};
					const result = await (window
						? dialog.showOpenDialog(window, options)
						: dialog.showOpenDialog(options));
					return result.canceled ? undefined : result.filePaths[0];
				},
				AgentChannels.policyPickDirectory
			)
		);

		ipcMain.handle(
			AgentChannels.policyNormalizeDirectory,
			wrapAgentHandler(
				mainAccess,
				(value: unknown): string => {
					const typed = optionalTrimmedString(value);
					const target = typeof value === 'string' && existsSync(value) ? value : typed;
					if (!target || !path.isAbsolute(target) || /[*?[\]{}]/.test(target)) {
						throw new Error(phrase('absoluteFolder'));
					}
					return realPath(target);
				},
				AgentChannels.policyNormalizeDirectory
			)
		);

		ipcMain.handle(
			AgentChannels.ragIndex,
			wrapAgentHandler(
				mainAccess,
				(): Promise<RagIndexResult> => {
					return runRagIndexing();
				},
				AgentChannels.ragIndex
			)
		);

		ipcMain.handle(
			AgentChannels.ragGetStatus,
			wrapAgentHandler(mainAccess, getRagStatus, AgentChannels.ragGetStatus)
		);
		ipcMain.handle(
			AgentChannels.ragCancelIndex,
			wrapAgentHandler(mainAccess, cancelRagIndexing, AgentChannels.ragCancelIndex)
		);

		ipcMain.handle(
			AgentChannels.ragGetConfiguration,
			wrapAgentHandler(
				mainAccess,
				(): RagConfiguration => getRagConfiguration(),
				AgentChannels.ragGetConfiguration
			)
		);

		ipcMain.handle(
			AgentChannels.ragSaveConfiguration,
			wrapAgentHandler(
				mainAccess,
				(configuration: RagConfiguration): RagConfiguration => {
					const saved = saveRagConfiguration(authorizeRagDisclosure(configuration));
					return saved;
				},
				AgentChannels.ragSaveConfiguration
			)
		);

		ipcMain.handle(
			AgentChannels.ragSearch,
			wrapAgentHandler(
				mainAccess,
				(query: unknown, topK: unknown): Promise<RagMatch[]> => {
					const text = optionalTrimmedString(query);
					if (!text) throw new Error('Invalid search query.');
					const configuration = getRagConfiguration();
					if (configuration.enabled !== true) throw new Error(phrase('knowledgeDisabled'));
					return searchRag(
						text,
						configuration.indexName,
						typeof topK === 'number' ? topK : undefined
					);
				},
				AgentChannels.ragSearch
			)
		);

		ipcMain.handle(
			AgentChannels.ragPickFolder,
			wrapAgentHandler(
				mainAccess,
				async (): Promise<string | undefined> => {
					const window = BrowserWindow.getFocusedWindow();
					const options = {
						defaultPath: workspacePath(agent.config),
						properties: ['openDirectory' as const],
					};
					const result = await (window
						? dialog.showOpenDialog(window, options)
						: dialog.showOpenDialog(options));
					return result.canceled ? undefined : result.filePaths[0];
				},
				AgentChannels.ragPickFolder
			)
		);

		logger.info('AgentIpc', `Registered ${this.name} module`);
	}
}
