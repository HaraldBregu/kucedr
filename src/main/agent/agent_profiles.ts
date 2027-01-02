import { statSync } from 'node:fs';
import type Store from 'electron-store';
import { openStore } from '../shared/open_store';
import type { AgentMediaModelSettings } from '../../shared/agent_types';
import {
	AGENT_PROFILE_MODEL_KEYS,
	AGENT_TOOL_PROFILE_IDS,
	isAgentToolConfigurable,
	type AgentProfileModelKey,
	type AgentToolConfiguration,
	type AgentToolGrant,
	type AgentToolPermission,
	type AgentToolProfile,
	type AgentToolProfileId,
	type AgentToolReference,
	type AgentToolScope,
} from '../../shared/agent_tools';
import { getMcpToolCatalog } from '../mcp/mcp_catalog_get';
import { mcpToolHash } from '../mcp/mcp_catalog_tool_hash';
import { getMcpToolPermission } from '../mcp/mcp_tool_permission';
import { deserializeTaskStore, serializeTaskStore } from './agent_profile_tasks_storage';
import { live } from './permissions/live';
import { settingsLocation } from '../shared/settings_location';

type AgentProfileStore = {
	llm?: AgentMediaModelSettings;
	compact_llm?: AgentMediaModelSettings;
	subagent_llm?: AgentMediaModelSettings;
	tts?: AgentMediaModelSettings;
	stt?: AgentMediaModelSettings;
	rtv?: AgentMediaModelSettings;
	textToText: AgentMediaModelSettings;
	textToSpeech: AgentMediaModelSettings;
	speechToText: AgentMediaModelSettings;
	realtimeVoice: AgentMediaModelSettings;
	image: AgentMediaModelSettings;
	audio: AgentMediaModelSettings;
	video: AgentMediaModelSettings;
	permissions?: unknown;
	tools: Record<string, AgentToolConfiguration>;
	mcpTools: Record<string, Record<string, AgentToolConfiguration>>;
};
type StoredModelKey = Exclude<keyof AgentProfileStore, 'permissions' | 'tools' | 'mcpTools'>;

const EMPTY_MODEL: AgentMediaModelSettings = { providerId: '', modelId: '', options: {} };
const DEFAULT_TOOL: AgentToolConfiguration = { permission: 'allow' };
const DEFAULT_TOOL_SETTINGS: Record<string, AgentToolConfiguration> = {
	memory: { permission: 'ask' },
	bot_create: { permission: 'ask' },
	bot_update: { permission: 'ask' },
	bot_delete: { permission: 'ask' },
	bot_task: { permission: 'ask' },
};
const settingsDirectory = settingsLocation();
const SHARED_PROFILE_IDS = new Set<AgentToolProfileId>(['chat', 'voice', 'tasks']);
const profileStoreName = (profileId: AgentToolProfileId): string =>
	SHARED_PROFILE_IDS.has(profileId) ? profileId : `${profileId}-agent`;
const PROFILE_MODEL_KEYS: Record<AgentToolProfileId, readonly AgentProfileModelKey[]> = {
	chat: ['textToText', 'textToSpeech', 'speechToText', 'image', 'audio', 'video'],
	voice: ['realtimeVoice'],
	tasks: ['textToText', 'image', 'audio', 'video'],
};
const storedModelKey = (
	profileId: AgentToolProfileId,
	modelKey: AgentProfileModelKey
): StoredModelKey =>
	profileId === 'tasks' && modelKey === 'textToText'
		? 'llm'
		: profileId === 'chat' && modelKey === 'textToText'
			? 'llm'
			: profileId === 'chat' && modelKey === 'textToSpeech'
				? 'tts'
				: profileId === 'chat' && modelKey === 'speechToText'
					? 'stt'
					: profileId === 'voice' && modelKey === 'realtimeVoice'
						? 'rtv'
						: modelKey;

const stores = Object.fromEntries(
	AGENT_TOOL_PROFILE_IDS.map((profileId) => [
		profileId,
		openStore<Partial<AgentProfileStore>>({
			name: profileStoreName(profileId),
			cwd: settingsDirectory,
			accessPropertiesByDotNotation: false,
			// Task prompts are personal data; the store is sealed while the vault is on.
			...(profileId === 'tasks'
				? { serialize: serializeTaskStore, deserialize: deserializeTaskStore }
				: {}),
		}),
	])
) as Record<AgentToolProfileId, Store<Partial<AgentProfileStore>>>;

function defaults(): AgentProfileStore {
	return {
		compact_llm: { ...EMPTY_MODEL },
		subagent_llm: { ...EMPTY_MODEL },
		textToText: { ...EMPTY_MODEL },
		textToSpeech: { ...EMPTY_MODEL },
		speechToText: { ...EMPTY_MODEL },
		realtimeVoice: { ...EMPTY_MODEL },
		image: { ...EMPTY_MODEL },
		audio: { ...EMPTY_MODEL },
		video: { ...EMPTY_MODEL },
		tools: {},
		mcpTools: {},
	};
}

function profileStore(profileId: AgentToolProfileId): Store<Partial<AgentProfileStore>> {
	return stores[profileId];
}

function normalizeToolConfiguration(value: unknown): AgentToolConfiguration {
	if (value && typeof value === 'object') {
		const { permission, expiresAt, workspace, hash } = value as {
			permission?: unknown;
			expiresAt?: unknown;
			workspace?: unknown;
			hash?: unknown;
		};
		if (permission === 'ask' || permission === 'allow' || permission === 'deny') {
			return permission === 'allow'
				? {
						permission,
						...(typeof expiresAt === 'string' ? { expiresAt } : {}),
						...(typeof workspace === 'string' ? { workspace } : {}),
						...(typeof hash === 'string' ? { hash } : {}),
					}
				: { permission };
		}
	}
	return { ...DEFAULT_TOOL };
}

const current = (
	tools: Record<string, AgentToolConfiguration>
): Record<string, AgentToolConfiguration> =>
	Object.fromEntries(Object.entries(tools).filter(([, settings]) => live(settings)));

const definition = (serverId: string, toolName: string): string | undefined => {
	const tool = getMcpToolCatalog(serverId)?.find((entry) => entry.name === toolName);
	return tool && mcpToolHash(tool);
};

const unchanged = (serverId: string, toolName: string, { hash }: AgentToolConfiguration): boolean =>
	hash === undefined || hash === definition(serverId, toolName);

const parsed = new Map<AgentToolProfileId, { stamp: string; profile: AgentProfileStore }>();

function load(profileId: AgentToolProfileId): AgentProfileStore {
	if (profileId === 'tasks') return parse(profileId);
	const stat = statSync(profileStore(profileId).path, { throwIfNoEntry: false });
	const stamp = `${stat?.mtimeMs}:${stat?.size}`;
	let cached = parsed.get(profileId);
	if (cached?.stamp !== stamp) {
		cached = { stamp, profile: parse(profileId) };
		parsed.set(profileId, cached);
	}
	return structuredClone(cached.profile);
}

function read(profileId: AgentToolProfileId): AgentProfileStore {
	const profile = load(profileId);
	return {
		...profile,
		tools: current(profile.tools),
		mcpTools: Object.fromEntries(
			Object.entries(profile.mcpTools).map(([serverId, tools]) => [serverId, current(tools)])
		),
	};
}

function parse(profileId: AgentToolProfileId): AgentProfileStore {
	const stored = profileStore(profileId).store;
	const fallback = defaults();
	return {
		...fallback,
		tools: Object.fromEntries(
			Object.entries(stored.tools ?? {}).map(([id, settings]) => [
				id,
				normalizeToolConfiguration(settings),
			])
		),
		mcpTools: Object.fromEntries(
			Object.entries(stored.mcpTools ?? {}).map(([serverId, settings]) => [
				serverId,
				Object.fromEntries(
					Object.entries(settings).map(([toolName, configuration]) => [
						toolName,
						normalizeToolConfiguration(configuration),
					])
				),
			])
		),
		...Object.fromEntries(
			AGENT_PROFILE_MODEL_KEYS.map((key) => [
				key,
				{
					...fallback[key],
					...(stored[storedModelKey(profileId, key)] ?? {}),
					options: { ...(stored[storedModelKey(profileId, key)]?.options ?? {}) },
				},
			])
		),
	};
}

function write(profileId: AgentToolProfileId, next: AgentProfileStore): void {
	const profile = {
		...Object.fromEntries(
			PROFILE_MODEL_KEYS[profileId].map((key) => [
				storedModelKey(profileId, key),
				{ ...EMPTY_MODEL, ...next[key], options: { ...next[key].options } },
			])
		),
		tools: { ...next.tools },
		mcpTools: structuredClone(next.mcpTools),
	} as AgentProfileStore;
	const existing = profileStore(profileId).store;
	const legacyKeys = ['providerId', 'modelId', 'modelOptions'];
	const profileKeys = [
		'llm',
		'tts',
		'stt',
		'rtv',
		...AGENT_PROFILE_MODEL_KEYS,
		'tools',
		'mcpTools',
	];
	const preserved = SHARED_PROFILE_IDS.has(profileId)
		? Object.fromEntries(
				Object.entries(existing).filter(
					([key]) => ![...legacyKeys, ...profileKeys, 'schemaVersion', 'migrations'].includes(key)
				)
			)
		: {};
	profileStore(profileId).store = { ...preserved, ...profile };
	parsed.clear();
}

// Runs once the app is ready: the tasks store is sealed, and the system keystore opens only then.
export function normalizeAgentProfiles(): void {
	for (const profileId of AGENT_TOOL_PROFILE_IDS) write(profileId, read(profileId));
}

export function getAgentProfileDocument(profileId: AgentToolProfileId): Record<string, unknown> {
	return structuredClone(profileStore(profileId).store);
}

export function getAgentProfilePermissions(profileId: AgentToolProfileId): unknown {
	return structuredClone(profileStore(profileId).get('permissions'));
}

export function setAgentProfilePermissions(
	profileId: AgentToolProfileId,
	permissions: unknown
): void {
	profileStore(profileId).set('permissions', structuredClone(permissions));
}

export function setAgentProfileDocument(
	profileId: AgentToolProfileId,
	document: Record<string, unknown>
): void {
	const { schemaVersion: _schemaVersion, migrations: _migrations, ...next } = document;
	profileStore(profileId).store = next as Partial<AgentProfileStore>;
}

export function getAgentProfileModel(
	profileId: AgentToolProfileId,
	modelKey: AgentProfileModelKey
): AgentMediaModelSettings {
	return structuredClone(read(profileId)[modelKey]);
}

export function getCompactChatModel(): AgentMediaModelSettings {
	const model = profileStore('chat').get('compact_llm');
	return {
		...EMPTY_MODEL,
		...(model ?? {}),
		options: { ...(model?.options ?? {}) },
	};
}

export function setCompactChatModel(settings: AgentMediaModelSettings): AgentMediaModelSettings {
	const next = {
		providerId: settings.providerId.trim(),
		modelId: settings.modelId.trim(),
		options: { ...settings.options },
	};
	profileStore('chat').set('compact_llm', next);
	return structuredClone(next);
}

export function getSubagentChatModel(): AgentMediaModelSettings {
	const model = profileStore('chat').get('subagent_llm');
	return {
		...EMPTY_MODEL,
		...(model ?? {}),
		options: { ...(model?.options ?? {}) },
	};
}

export function setSubagentChatModel(settings: AgentMediaModelSettings): AgentMediaModelSettings {
	const next = {
		providerId: settings.providerId.trim(),
		modelId: settings.modelId.trim(),
		options: { ...settings.options },
	};
	profileStore('chat').set('subagent_llm', next);
	return structuredClone(next);
}

export function setAgentProfileModel(
	profileId: AgentToolProfileId,
	modelKey: AgentProfileModelKey,
	settings: AgentMediaModelSettings
): AgentMediaModelSettings {
	if (!PROFILE_MODEL_KEYS[profileId].includes(modelKey)) {
		throw new Error(`Unsupported ${modelKey} model for ${profileId}.`);
	}
	const current = read(profileId);
	const next = {
		providerId: settings.providerId.trim(),
		modelId: settings.modelId.trim(),
		options: { ...settings.options },
	};
	write(profileId, { ...current, [modelKey]: next });
	return structuredClone(next);
}

export function getAgentProfileTools(profileId: AgentToolProfileId): AgentToolProfile {
	const profile = read(profileId);
	return {
		tools: { ...DEFAULT_TOOL_SETTINGS, ...profile.tools },
		mcp: Object.fromEntries(
			Object.entries(profile.mcpTools).map(([serverId, tools]) => [
				serverId,
				Object.fromEntries(
					Object.entries(tools).filter(([toolName, settings]) => unchanged(serverId, toolName, settings))
				),
			])
		),
	};
}

export function setAgentProfileTool(
	profileId: AgentToolProfileId,
	tool: AgentToolReference,
	settings: AgentToolConfiguration
): AgentToolProfile {
	const current = read(profileId);
	if (tool.kind === 'builtin') {
		current.tools[tool.id] = { ...settings };
	} else {
		const hash = settings.permission === 'allow' ? definition(tool.serverId, tool.toolName) : undefined;
		// An Allow is given to a known definition; while the server's tools are not listed there is none to give it to.
		if (settings.permission === 'allow' && !hash) return getAgentProfileTools(profileId);
		current.mcpTools[tool.serverId] = {
			...current.mcpTools[tool.serverId],
			[tool.toolName]: { ...settings, ...(hash ? { hash } : {}) },
		};
	}
	write(profileId, current);
	return getAgentProfileTools(profileId);
}

export function limitAgentProfileMcpTools(
	serverId: string,
	permission: 'ask' | 'deny',
	toolName?: string
): void {
	const looser = permission === 'deny' ? ['allow', 'ask'] : ['allow'];
	for (const profileId of AGENT_TOOL_PROFILE_IDS) {
		const profile = read(profileId);
		if (!Object.hasOwn(profile.mcpTools, serverId)) continue;
		const tools = Object.entries(profile.mcpTools[serverId]);
		const kept = tools.filter(
			([name, settings]) => (toolName !== undefined && name !== toolName) || !looser.includes(settings.permission)
		);
		if (kept.length === tools.length) continue;
		write(profileId, {
			...profile,
			mcpTools: { ...profile.mcpTools, [serverId]: Object.fromEntries(kept) },
		});
	}
}

export function getAgentProfileGrant(
	profileId: AgentToolProfileId,
	tool: AgentToolReference
): AgentToolConfiguration | undefined {
	const profile = read(profileId);
	const tools =
		tool.kind === 'builtin'
			? profile.tools
			: Object.hasOwn(profile.mcpTools, tool.serverId)
				? profile.mcpTools[tool.serverId]
				: {};
	const key = tool.kind === 'builtin' ? tool.id : tool.toolName;
	const grant = Object.hasOwn(tools, key) ? tools[key] : undefined;
	return grant && tool.kind === 'mcp' && !unchanged(tool.serverId, key, grant) ? undefined : grant;
}

export function getAgentToolDefault(tool: AgentToolReference, scope?: AgentToolScope): AgentToolPermission {
	// Memory asks before a change; looking a fact up is only a read.
	if (tool.kind === 'builtin' && tool.id === 'memory' && scope === 'read') return DEFAULT_TOOL.permission;
	if (tool.kind === 'builtin')
		return (
			DEFAULT_TOOL_SETTINGS[tool.id] ??
			(tool.id.startsWith('mdl__') ? { permission: 'ask' } : DEFAULT_TOOL)
		).permission;
	// A task runs with no one to answer, so "ask" stays ask and resolves to a refusal there.
	return getMcpToolPermission(tool.serverId, tool.toolName) ?? 'ask';
}

export function listAgentProfileGrants(profileId: AgentToolProfileId): AgentToolGrant[] {
	const profile = read(profileId);
	return [
		...Object.entries(profile.tools).map(([id, settings]) => ({
			tool: { kind: 'builtin' as const, id },
			settings,
		})),
		...Object.entries(profile.mcpTools).flatMap(([serverId, tools]) =>
			Object.entries(tools)
				.filter(([toolName, settings]) => unchanged(serverId, toolName, settings))
				.map(([toolName, settings]) => ({
					tool: { kind: 'mcp' as const, serverId, toolName },
					settings,
				}))
		),
	]
		.filter(({ tool, settings }) => settings.permission === 'allow' && isAgentToolConfigurable(tool))
		.map(({ tool, settings }) => ({
			tool,
			...(settings.expiresAt ? { expiresAt: settings.expiresAt } : {}),
			...(settings.workspace ? { workspace: settings.workspace } : {}),
		}));
}

export function revokeAgentProfileGrants(profileId: AgentToolProfileId): void {
	const profile = read(profileId);
	const kept = (
		tools: Record<string, AgentToolConfiguration>
	): Record<string, AgentToolConfiguration> =>
		Object.fromEntries(Object.entries(tools).filter(([, settings]) => settings.permission !== 'allow'));
	write(profileId, {
		...profile,
		tools: kept(profile.tools),
		mcpTools: Object.fromEntries(
			Object.entries(profile.mcpTools).map(([serverId, tools]) => [serverId, kept(tools)])
		),
	});
}

export function agentProfileStorePath(profileId: AgentToolProfileId): string {
	return profileStore(profileId).path;
}
