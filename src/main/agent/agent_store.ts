import { BOT_FUNCTIONS } from '../../shared/bot_functions';
import { z } from 'zod';
import path from 'node:path';
import type {
	AgentRunBudget,
	AgentChatbotModelKind,
	AgentMediaModelSettings,
	AgentToolModelKind,
	AgentVoiceModelKind,
} from '../../shared/agent_types';
import type {
	AgentToolConfiguration,
	AgentToolProfile,
	AgentToolProfileId,
	AgentToolReference,
	AgentToolScope,
} from '../../shared/agent_tools';
import { isAgentToolConfigurable } from '../../shared/agent_tools';
import type { ChatHarness } from '../../shared/coding_types';
import { chatHarness } from '../../shared/harness';
import type { MemoryRoute } from '../../shared/memory_types';
import { agentLocation } from '../shared/agent_location';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { currentWorkspace } from '../workspaces/current';
import { excludedFolders } from '../workspaces/excluded';
import { resolveWorkspace } from '../workspaces/resolve';
import { getResolvedProvider } from '../settings_store';
import { chatOverride } from './override';
import { decide } from './permissions/decide';
import { storePermissions } from './permissions/store';
import { storedPermissions } from './permissions/stored';
import { migratePermissions } from './permissions/migrate_permissions';
import { normalizePermissionsSchema } from './permissions/normalize_permissions_schema';
import {
	EMPTY_PERMISSIONS,
	type PermissionBucket,
	type PermissionKind,
	type PermissionRule,
	type PermissionsSchema,
} from './permissions/permissions_types';
import { withDefaultPermissions } from './permissions/with_default_permissions';
import { withoutDefaultPermissions } from './permissions/without_default_permissions';
import {
	getAgentProfileDocument,
	getCompactChatModel,
	getSubagentChatModel,
	getAgentProfileModel,
	getAgentProfileGrant,
	getAgentProfileTools,
	getAgentToolDefault,
	setAgentProfileDocument,
	setCompactChatModel,
	setSubagentChatModel,
	setAgentProfileModel,
	setAgentProfileTool,
} from './agent_profiles';

const legacyLibraryRule: PermissionRule = {
	root: path.resolve(resolveWorkspace(DEFAULT_WORKSPACE).library),
	recursive: true,
};
migratePermissions({ root: path.resolve(agentLocation()), recursive: true }, legacyLibraryRule);
const RUNTIME_TOOL_KEYS = {
	subagent: 'subagent',
	read: 'read_file',
	write: 'write_file',
	edit: 'edit_file',
	patch: 'apply_patch',
	bash: 'execute_command',
	process: 'manage_process',
	search_web: 'search_web',
	fetch_web_page: 'fetch_web_page',
	use_web_browser: 'use_web_browser',
	messages: 'messages',
	media: 'media',
	application: 'application',
	channels: 'channels',
	knowledge: 'knowledge',
	profile: 'profile',
	memory: 'memory',
	task: 'task',
	bot: 'bot',
	skill: 'skill',
	plugin_tool: 'plugin_tool',
	ask: 'request_user_input',
} as const;
export const AGENT_RUNTIME_TOOL_IDS = Object.keys(RUNTIME_TOOL_KEYS);

function chatModel(): AgentMediaModelSettings {
	const saved = chatOverride()?.get('llm');
	return saved && getResolvedProvider(saved.providerId)
		? structuredClone(saved)
		: getAgentProfileModel('chat', 'textToText');
}
function setChatModel(change: Partial<AgentMediaModelSettings>): void {
	const store = chatOverride();
	if (store) store.set('llm', { ...chatModel(), ...change });
	else setAgentProfileModel('chat', 'textToText', { ...chatModel(), ...change });
}
// The coding agent new chats of the main agent start on in place of the model; a workspace with a model of its own has its own.
export function getHarness(): ChatHarness | undefined {
	const store = chatOverride();
	return chatHarness(store?.has('llm') ? store.get('harness') : getAgentProfileDocument('chat').harness);
}
export function setHarness(harness?: ChatHarness): void {
	if (!harness && !getHarness()) return;
	const store = chatOverride();
	if (store) {
		if (!store.has('llm')) store.set('llm', chatModel());
		if (harness) store.set('harness', harness);
		else store.delete('harness');
		return;
	}
	const { harness: _harness, ...document } = getAgentProfileDocument('chat');
	setAgentProfileDocument('chat', harness ? { ...document, harness } : document);
}
export function setDefaultModel({ providerId, modelId }: MemoryRoute): void {
	setHarness();
	const current = chatModel();
	if (current.providerId !== providerId || current.modelId !== modelId) setChatModel({ providerId, modelId, options: {} });
}
export function isModelOverridden(): boolean {
	return chatOverride()?.has('llm') === true;
}
export function clearModelOverride(): void {
	chatOverride()?.delete('llm');
	chatOverride()?.delete('harness');
}
export function getProviderId(): string | undefined {
	return chatModel().providerId || undefined;
}
export function setProviderId(providerId: string): void {
	setHarness();
	setChatModel({ providerId, ...(providerId !== chatModel().providerId ? { options: {} } : {}) });
}
export function getModelId(): string | undefined {
	return chatModel().modelId || undefined;
}
export function setModelId(modelId: string): void {
	setHarness();
	setChatModel({ modelId, ...(modelId !== chatModel().modelId ? { options: {} } : {}) });
}
export function getModelOptions(): Record<string, unknown> {
	return chatModel().options;
}
export function setModelOptions(options: Record<string, unknown>): void {
	// A workspace's first model of its own keeps the coding agent it took from the default.
	setHarness(getHarness());
	setChatModel({ options });
}
export function getChatbotModel(kind: AgentChatbotModelKind): AgentMediaModelSettings {
	return getAgentProfileModel('chat', kind);
}
export function setChatbotModel(
	kind: AgentChatbotModelKind,
	settings: AgentMediaModelSettings
): void {
	setAgentProfileModel('chat', kind, settings);
}

const runBudgetSchema = z.object({
	turns: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
	tokens: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
}).strict();

export function getRunBudget(): AgentRunBudget {
	const budget = runBudgetSchema.safeParse(getAgentProfileDocument('chat').runBudget);
	return budget.success ? budget.data : {};
}

export function setRunBudget(value: unknown): AgentRunBudget {
	const budget = runBudgetSchema.parse(value);
	setAgentProfileDocument('chat', { ...getAgentProfileDocument('chat'), runBudget: budget });
	return budget;
}

export function getCompactModel(): AgentMediaModelSettings | undefined {
	const model = getCompactChatModel();
	return model.providerId && model.modelId ? model : undefined;
}

export function setCompactModel(settings: AgentMediaModelSettings): AgentMediaModelSettings {
	return setCompactChatModel(settings);
}

export function getSubagentModel(): AgentMediaModelSettings | undefined {
	const model = getSubagentChatModel();
	return model.providerId && model.modelId ? model : undefined;
}

export function setSubagentModel(settings: AgentMediaModelSettings): AgentMediaModelSettings {
	return setSubagentChatModel(settings);
}

export function getVoiceModel(kind: AgentVoiceModelKind): AgentMediaModelSettings {
	return getAgentProfileModel('voice', kind);
}
export function setVoiceModel(kind: AgentVoiceModelKind, settings: AgentMediaModelSettings): void {
	setAgentProfileModel('voice', kind, settings);
}
export function getToolModel(
	kind: AgentToolModelKind,
	profileId: AgentToolProfileId = 'chat'
): AgentMediaModelSettings {
	return getAgentProfileModel(profileId, kind);
}
export function setToolModel(
	kind: AgentToolModelKind,
	settings: AgentMediaModelSettings,
	profileId: AgentToolProfileId = 'chat'
): void {
	setAgentProfileModel(profileId, kind, settings);
}
export function getToolProfile(profileId: AgentToolProfileId): AgentToolProfile {
	const profile = getAgentProfileTools(profileId);
	return {
		...profile,
		tools: Object.fromEntries(
			Object.entries(profile.tools).filter(([id]) =>
				isAgentToolConfigurable({ kind: 'builtin', id })
			)
		),
	};
}
export function setToolProfileTool(
	profileId: AgentToolProfileId,
	tool: AgentToolReference,
	settings: AgentToolConfiguration
): AgentToolProfile {
	if (tool.kind === 'builtin') {
		if (!(tool.id in RUNTIME_TOOL_KEYS) && !tool.id.startsWith('mdl__') && !BOT_FUNCTIONS.includes(tool.id))
			throw new Error('Unknown built-in tool.');
		if (!isAgentToolConfigurable(tool) && settings.permission !== 'allow') {
			throw new Error('Required system tools cannot be disabled.');
		}
		return setAgentProfileTool(profileId, tool, settings);
	}
	const serverId = tool.serverId.trim();
	const toolName = tool.toolName.trim();
	if (!serverId || !toolName) throw new Error('Invalid MCP tool.');
	return setAgentProfileTool(profileId, { kind: 'mcp', serverId, toolName }, settings);
}
export function getToolConfiguration(
	profileId: AgentToolProfileId,
	tool: AgentToolReference,
	scope: AgentToolScope = 'spend'
): AgentToolConfiguration {
	if (!isAgentToolConfigurable(tool)) return { permission: 'allow' };
	return {
		permission: decide({
			principal: profileId,
			scope,
			grant: getAgentProfileGrant(profileId, tool),
			fallback: getAgentToolDefault(tool, scope),
			workspace: currentWorkspace().id,
		}),
	};
}

export function getPermissions(): PermissionsSchema {
	const workspace = currentWorkspace();
	const workspaceRule: PermissionRule = { root: path.resolve(workspace.files), recursive: true };
	return withDefaultPermissions(
		withoutDefaultPermissions(
			normalizePermissionsSchema(storedPermissions(workspace)).permissions,
			workspaceRule,
			legacyLibraryRule
		),
		workspaceRule,
		excludedFolders(workspace.id)
	);
}
export function setPermissions(permissions: PermissionsSchema): PermissionsSchema {
	const workspace = currentWorkspace();
	const own: PermissionRule = { root: path.resolve(workspace.files), recursive: true };
	const given = normalizePermissionsSchema(permissions).permissions;
	const before = normalizePermissionsSchema(storedPermissions(workspace)).permissions;
	const stored = withoutDefaultPermissions(given, own);
	for (const kind of ['read', 'write', 'exec'] as const)
		if ([given, before].every((rules) => rules[kind].allow.some((rule) => rule.root === own.root && rule.recursive)))
			stored[kind].allow.push(own);
	const excluded = excludedFolders(workspace.id);
	for (const kind of ['read', 'write', 'exec'] as const)
		stored[kind].deny.push(
			...before[kind].deny.filter(
				({ root, recursive }) =>
					recursive && excluded.includes(root) && !stored[kind].deny.some((rule) => rule.recursive && rule.root === root)
			)
		);
	return savePermissions(stored);
}
function savePermissions(stored: PermissionsSchema): PermissionsSchema {
	const workspace = currentWorkspace();
	if (workspace.id === DEFAULT_WORKSPACE) {
		const { droppedRules: _droppedRules, ...document } = getAgentProfileDocument('chat');
		setAgentProfileDocument('chat', { ...document, permissions: stored });
	} else storePermissions(workspace, stored);
	return getPermissions();
}
export function addPermissionRule(
	kind: PermissionKind,
	bucket: PermissionBucket,
	rule: PermissionRule
): void {
	if (
		getPermissions()[kind][bucket].some(
			(entry) => entry.root === rule.root && entry.recursive === rule.recursive
		)
	)
		return;
	const workspace = currentWorkspace();
	const { permissions } = normalizePermissionsSchema(storedPermissions(workspace));
	storePermissions(workspace, {
		...permissions,
		[kind]: { ...permissions[kind], [bucket]: [...permissions[kind][bucket], { ...rule }] },
	});
}
export function resetPermissions(): PermissionsSchema {
	return savePermissions(EMPTY_PERMISSIONS);
}
