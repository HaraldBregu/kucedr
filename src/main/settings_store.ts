import type { FollowingWindow } from '../shared/follows';
import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import { withinWorkspace } from './workspaces/within';
import { z } from 'zod';
import { openStore } from './shared/open_store';
import type { ModelPriceOverride } from '../shared/model_types';
import { normalizeProviderId } from '../shared/provider_types';
import type {
	ResolvedProvider,
	StoredProvider,
	StoredProviderKind,
} from '../shared/provider_types';
import { accountToken } from './cloud/token';
import { speak } from './speak';
import { migrateStorageSettings } from './backup/store';
import { migrateMcpStoreFromProviders } from './mcp/mcp_store_state';
import { getTaskState, setTaskState, taskStorePath } from './tasks/tasks_store';
import type { PersistedTaskState } from './tasks/tasks_types';
import {
	UPDATE_CHANNELS,
	APP_LANGUAGES,
	type AppLanguage,
	type AppLaunchState,
	type AppTheme,
	type UpdateChannel,
	type WorkspaceReader,
	READER_THEMES,
	READER_FONTS,
	READER_HEADING_FONTS,
	CHAT_TEXT_SIZES,
	type ChatTextSize,
	APP_FONTS,
	APP_SETTING_DEFAULTS,
	type AppFont,
	ICON_STROKE,
	ZOOM_FACTORS,
	type ZoomFactor,
} from '../shared/app_types';
import {
	getModelProvidersState,
	setModelProvidersState,
	getDatabaseProvidersState,
	setDatabaseProvidersState,
} from './providers/providers_index';
import {
	getRagConfiguration,
	ragConfigurationExisted,
	saveRagConfiguration,
} from './agent/knowledge/rag/rag_store';
import { DEFAULT_WINDOW_SIZE, WINDOW_SIZES, type WindowSize } from '../shared/window_size';
import { loadProviders } from './models';
import { pluginSettings } from './plugins/plugins_settings';
import { CUSTOM_PROVIDER_ID } from '../shared/providers/custom';
import { settingsLocation } from './shared/settings_location';

export type AppSettingsState = {
	trayEnabled: boolean;
	lastWorkspace: string;
	terminalWorkspace: string;
	botsFollows: boolean;
	terminalFollows: boolean;
	keepAwake: boolean;
	soundFeedbackEnabled: boolean;
	notificationsEnabled: boolean;
	chatFullWidth: boolean;
	chatOutline: boolean;
	agentCursor: boolean;
	reopenTabs: boolean;
	agentMessaging: boolean;
	keepLess: boolean;
	updateChannel: UpdateChannel;
	chatTextSize: ChatTextSize;
	font: AppFont;
	iconStroke: number;
	zoomFactor: ZoomFactor;
	workspaceWideContent: boolean;
	sidebarTranslucency: boolean;
	workspaceReader: WorkspaceReader;
	language: AppLanguage;
	theme: AppTheme;
	selectedTheme: import('../shared/plugin_types').ThemeSelection | null;
	windowSize: WindowSize;
	windowBounds: { width: number; height: number } | null;
	windowMaximized: boolean;
	microphoneInputId: string;
	launchCount: number;
	priceOverrides: Record<string, ModelPriceOverride>;
};

const APP_SETTINGS_STORE_NAME = 'app';

const DEFAULT_APP_SETTINGS: AppSettingsState = {
	...APP_SETTING_DEFAULTS,
	trayEnabled: true,
	lastWorkspace: '',
	terminalWorkspace: '',
	botsFollows: false,
	terminalFollows: false,
	keepAwake: false,
	notificationsEnabled: process.platform !== 'darwin',
	agentCursor: true,
	reopenTabs: true,
	agentMessaging: false,
	keepLess: false,
	zoomFactor: 1,
	workspaceWideContent: false,
	sidebarTranslucency: false,
	workspaceReader: { theme: 'system', font: 'system', headingFont: 'body', size: 13 },
	selectedTheme: null,
	windowSize: DEFAULT_WINDOW_SIZE,
	windowBounds: null,
	windowMaximized: false,
	microphoneInputId: 'default',
	launchCount: 0,
	priceOverrides: {},
};

const settingsDirectory = settingsLocation();

const store = openStore<AppSettingsState>({
	name: APP_SETTINGS_STORE_NAME,
	cwd: settingsDirectory,
	accessPropertiesByDotNotation: false,
	defaults: DEFAULT_APP_SETTINGS,
});
speak(getLanguage());

type LegacyAppSettingsState = AppSettingsState & {
	cloud?: unknown;
	databaseConfiguration?: { providerId?: string; databaseId?: string };
	modelSelections?: {
		embedding?: { providerId: string; modelId: string };
	};
};

const persistedSettings = { ...store.store } as LegacyAppSettingsState;
const legacyDatabase = persistedSettings.databaseConfiguration;
const legacyEmbedding = persistedSettings.modelSelections?.embedding;
if (legacyDatabase || legacyEmbedding)
	withinWorkspace(DEFAULT_WORKSPACE, () => {
		const configuration = getRagConfiguration();
		const hasRagDatabase =
			ragConfigurationExisted &&
			Boolean(configuration.databaseProviderId && configuration.databaseId);
		const hasLegacyDatabase = Boolean(legacyDatabase?.providerId && legacyDatabase.databaseId);
		const hasRagEmbedding = Boolean(
			configuration.embeddingProviderId && configuration.embeddingModelId
		);
		const hasLegacyEmbedding = Boolean(legacyEmbedding?.providerId && legacyEmbedding.modelId);
		saveRagConfiguration({
			...configuration,
			databaseProviderId: hasRagDatabase
				? configuration.databaseProviderId
				: hasLegacyDatabase
					? legacyDatabase?.providerId?.trim() || ''
					: '',
			databaseId: hasRagDatabase
				? configuration.databaseId
				: hasLegacyDatabase
					? legacyDatabase?.databaseId?.trim() || ''
					: '',
			embeddingProviderId: hasRagEmbedding
				? configuration.embeddingProviderId
				: hasLegacyEmbedding
					? legacyEmbedding?.providerId?.trim() || ''
					: '',
			embeddingModelId: hasRagEmbedding
				? configuration.embeddingModelId
				: hasLegacyEmbedding
					? legacyEmbedding?.modelId?.trim() || ''
					: '',
		});
	});
migrateMcpStoreFromProviders();
delete persistedSettings.databaseConfiguration;
delete persistedSettings.modelSelections;
migrateStorageSettings(persistedSettings.cloud);
delete persistedSettings.cloud;
store.store = {
	...DEFAULT_APP_SETTINGS,
	...persistedSettings,
};

export const appSettingsStorePath = store.path;

export const taskConfigurationStorePath = taskStorePath;

export function getTrayEnabled(): boolean {
	return store.get('trayEnabled');
}

export function setTrayEnabled(enabled: boolean): void {
	store.set('trayEnabled', enabled);
}

export function getLastWorkspace(): string {
	return store.get('lastWorkspace');
}

export function setLastWorkspace(id: string): void {
	if (getLastWorkspace() !== id) store.set('lastWorkspace', id);
}

// The workspace the terminal window shows, apart from the one the main window was on last.
export function getTerminalWorkspace(): string {
	return store.get('terminalWorkspace');
}

export function setTerminalWorkspace(id: string): void {
	if (getTerminalWorkspace() !== id) store.set('terminalWorkspace', id);
}

// Whether a window stays above the others and shows on every desktop.
export function getFollows(window: FollowingWindow): boolean {
	return store.get(`${window}Follows`);
}

export function setFollows(window: FollowingWindow, enabled: boolean): void {
	store.set(`${window}Follows`, enabled);
}

export function getKeepAwake(): boolean {
	return store.get('keepAwake');
}

export function setKeepAwake(enabled: boolean): void {
	store.set('keepAwake', enabled);
}

export function getSoundFeedbackEnabled(): boolean {
	return store.get('soundFeedbackEnabled');
}

export function setSoundFeedbackEnabled(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid sound feedback setting.');
	store.set('soundFeedbackEnabled', enabled);
}

export function getNotificationsEnabled(): boolean {
	return store.get('notificationsEnabled');
}

export function setNotificationsEnabled(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid notifications setting.');
	store.set('notificationsEnabled', enabled);
}

export function getChatFullWidth(): boolean {
	return store.get('chatFullWidth');
}

export function setChatFullWidth(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid chat width setting.');
	store.set('chatFullWidth', enabled);
}

export function getChatOutline(): boolean {
	return store.get('chatOutline');
}

export function setChatOutline(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid chat outline setting.');
	store.set('chatOutline', enabled);
}

export function getAgentCursor(): boolean {
	return store.get('agentCursor');
}

export function setAgentCursor(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid agent cursor setting.');
	store.set('agentCursor', enabled);
}

export function getReopenTabs(): boolean {
	return store.get('reopenTabs');
}

export function setReopenTabs(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid reopen tabs setting.');
	store.set('reopenTabs', enabled);
}

export function getAgentMessaging(): boolean {
	return store.get('agentMessaging') === true;
}

export function setAgentMessaging(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid agent messaging setting.');
	store.set('agentMessaging', enabled);
}

export function getKeepLess(): boolean {
	return store.get('keepLess') === true;
}

export function setKeepLess(enabled: boolean): boolean {
	if (typeof enabled !== 'boolean') throw new Error('Invalid keep less setting.');
	store.set('keepLess', enabled);
	return enabled;
}

export function getUpdateChannel(): UpdateChannel {
	const channel = store.get('updateChannel');
	return UPDATE_CHANNELS.includes(channel) ? channel : DEFAULT_APP_SETTINGS.updateChannel;
}

export function setUpdateChannel(channel: UpdateChannel): void {
	if (!UPDATE_CHANNELS.includes(channel)) throw new Error('Invalid update channel.');
	store.set('updateChannel', channel);
}

export function getChatTextSize(): ChatTextSize {
	const size = store.get('chatTextSize');
	return CHAT_TEXT_SIZES.includes(size) ? size : DEFAULT_APP_SETTINGS.chatTextSize;
}

export function setChatTextSize(size: ChatTextSize): void {
	if (!CHAT_TEXT_SIZES.includes(size)) throw new Error('Invalid chat text size setting.');
	store.set('chatTextSize', size);
}

export function getFont(): AppFont {
	const font = store.get('font');
	return APP_FONTS.includes(font) ? font : DEFAULT_APP_SETTINGS.font;
}

export function setFont(font: AppFont): void {
	if (!APP_FONTS.includes(font)) throw new Error('Invalid font setting.');
	store.set('font', font);
}

const validIconStroke = (stroke: unknown): stroke is number =>
	typeof stroke === 'number' && stroke >= ICON_STROKE.min && stroke <= ICON_STROKE.max && Number.isInteger((stroke - ICON_STROKE.min) / ICON_STROKE.step);

export function getIconStroke(): number {
	const stroke = store.get('iconStroke');
	return validIconStroke(stroke) ? stroke : DEFAULT_APP_SETTINGS.iconStroke;
}

export function setIconStroke(stroke: number): void {
	if (!validIconStroke(stroke)) throw new Error('Invalid icon stroke setting.');
	store.set('iconStroke', stroke);
}

export function getZoomFactor(): ZoomFactor {
	const factor = store.get('zoomFactor');
	return ZOOM_FACTORS.includes(factor) ? factor : 1;
}

export function setZoomFactor(factor: ZoomFactor): void {
	if (!ZOOM_FACTORS.includes(factor)) throw new Error('Invalid zoom setting.');
	store.set('zoomFactor', factor);
}

export function getWorkspaceWideContent(): boolean {
	return store.get('workspaceWideContent');
}

export function getSidebarTranslucency(): boolean {
	return store.get('sidebarTranslucency');
}

export function setSidebarTranslucency(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid sidebar translucency setting.');
	store.set('sidebarTranslucency', enabled);
}

export function setWorkspaceWideContent(enabled: boolean): void {
	if (typeof enabled !== 'boolean') throw new Error('Invalid workspace width setting.');
	store.set('workspaceWideContent', enabled);
}

export function getWorkspaceReader(): WorkspaceReader {
	return store.get('workspaceReader');
}

export function setWorkspaceReader(reader: WorkspaceReader): void {
	if (!READER_THEMES.includes(reader?.theme) || !READER_FONTS.includes(reader.font) || !READER_HEADING_FONTS.includes(reader.headingFont) || !Number.isInteger(reader.size) || reader.size < 12 || reader.size > 22) throw new Error('Invalid workspace reader setting.');
	store.set('workspaceReader', { theme: reader.theme, font: reader.font, headingFont: reader.headingFont, size: reader.size });
}

export function getLanguage(): AppLanguage {
	const language = store.get('language');
	return APP_LANGUAGES.includes(language) ? language : DEFAULT_APP_SETTINGS.language;
}

export function setLanguage(language: AppLanguage): void {
	store.set('language', language);
	speak(getLanguage());
}

export function getTheme(): AppTheme {
	return store.get('theme');
}

export function setTheme(theme: AppTheme): void {
	store.set('theme', theme);
}

export function getWindowSize(): WindowSize {
	const size = store.get('windowSize');
	return Object.hasOwn(WINDOW_SIZES, size) ? size : DEFAULT_WINDOW_SIZE;
}

export function setWindowSize(size: WindowSize): void {
	store.set('windowSize', size);
	store.set('windowBounds', null);
}

export function getWindowBounds(): { width: number; height: number } {
	return store.get('windowBounds') ?? WINDOW_SIZES[getWindowSize()];
}

export function setWindowBounds(width: number, height: number, maximized: boolean): void {
	store.set('windowBounds', { width, height });
	store.set('windowMaximized', maximized);
}

export function getWindowMaximized(): boolean {
	return store.get('windowMaximized');
}

export function getMicrophoneInputId(): string {
	return store.get('microphoneInputId');
}

export function setMicrophoneInputId(inputId: string): void {
	if (typeof inputId !== 'string' || !inputId.trim()) {
		throw new Error('Invalid microphone input ID.');
	}
	store.set('microphoneInputId', inputId);
}

export function recordAppLaunch(): AppLaunchState {
	const launchCount = store.get('launchCount') + 1;
	store.set('launchCount', launchCount);
	return { launchCount, isFirstLaunch: launchCount === 1 };
}

export function getLaunchState(): AppLaunchState {
	const launchCount = store.get('launchCount');
	return { launchCount, isFirstLaunch: launchCount === 1 };
}

const rate = z.number().finite().min(0).max(10_000);
const priceOverrideSchema = z.object({
	input: rate,
	cachedInput: rate.optional(),
	cacheWrite: rate.optional(),
	output: rate,
	from: z.iso.date().optional(),
}).strict();
const modelKey = (providerId: unknown, modelId: unknown): string =>
	`${normalizeProviderId(z.string().min(1).max(200).parse(providerId))}/${z.string().min(1).max(500).parse(modelId)}`;

export function getPriceOverride(providerId: string, modelId: string): ModelPriceOverride | null {
	return store.get('priceOverrides')[modelKey(providerId, modelId)] ?? null;
}

export function setPriceOverride(
	providerId: string,
	modelId: string,
	value: unknown
): ModelPriceOverride | null {
	const key = modelKey(providerId, modelId);
	const { [key]: _old, ...rest } = store.get('priceOverrides');
	const override =
		value === null ? null : { ...priceOverrideSchema.parse(value), date: new Date().toISOString().slice(0, 10) };
	store.set('priceOverrides', override ? { ...rest, [key]: override } : rest);
	return override;
}

export function getTaskConfiguration(): PersistedTaskState {
	return getTaskState();
}

export function setTaskConfiguration(configuration: PersistedTaskState): void {
	setTaskState(configuration);
}

function readProviders(kind: StoredProviderKind): StoredProvider[] {
	if (kind === 'models') return getModelProvidersState();
	if (kind === 'databases') return getDatabaseProvidersState();
	return [];
}

export function listProviders(kind?: StoredProviderKind): StoredProvider[] {
	const providers = kind
		? readProviders(kind)
		: [...readProviders('models'), ...readProviders('databases')];
	if (kind && kind !== 'models') return providers;
	for (const catalog of loadProviders()) {
		if (!catalog.plugin) continue;
		const apiKey =
			catalog.authentication === 'account'
				? accountToken()
				: pluginSettings(catalog.plugin.id).apiKey;
		if (!apiKey) continue;
		const index = providers.findIndex((provider) => provider.id === catalog.id);
		const provider = {
			...(index < 0
				? { id: catalog.id, name: catalog.name, baseUrl: catalog.baseUrl }
				: providers[index]),
			apiKey,
		};
		if (index < 0) providers.push(provider);
		else providers[index] = provider;
	}
	return providers;
}

export function getProvider(
	id: string,
	kind: StoredProviderKind = 'models'
): StoredProvider | undefined {
	return listProviders(kind).find((provider) => provider.id === id);
}

export function hasProvider(
	id: string,
	kind: StoredProviderKind = 'models'
): boolean {
	return getProvider(id, kind) !== undefined;
}

export function setProvider(
	provider: StoredProvider,
	kind: StoredProviderKind = 'models'
): StoredProvider {
	const providers = readProviders(kind);
	const index = providers.findIndex((entry) => entry.id === provider.id);
	if (index === -1) providers.push(provider);
	else providers[index] = provider;
	if (kind === 'databases') {
		setDatabaseProvidersState(providers);
	} else {
		setModelProvidersState(providers);
	}
	return provider;
}

export function deleteProvider(
	id: string,
	kind: StoredProviderKind = 'models'
): void {
	const remaining = readProviders(kind).filter((provider) => provider.id !== id);
	if (kind === 'databases') setDatabaseProvidersState(remaining);
	else setModelProvidersState(remaining);
}

export function clearProviders(): void {
	setModelProvidersState([]);
	setDatabaseProvidersState([]);
}

/** The selected provider resolved to the shape model adapters consume. */
export function getResolvedProvider(providerId: string | undefined): ResolvedProvider | undefined {
	if (!providerId) return undefined;
	const provider = getProvider(providerId, 'models');
	const catalogProvider = loadProviders().find((entry) => entry.id === providerId);
	if (!catalogProvider && providerId !== CUSTOM_PROVIDER_ID) return undefined;
	if (!provider && catalogProvider?.authentication !== 'none' && catalogProvider?.authentication !== 'account')
		return undefined;
	return {
		id: providerId,
		name: catalogProvider?.name ?? provider?.name,
		apiKey: provider?.apiKey ?? '',
		baseURL: provider?.baseUrl ?? catalogProvider?.baseUrl ?? '',
		...(catalogProvider?.authentication ? { authentication: catalogProvider.authentication } : {}),
	};
}

export { getStorageSettings, saveStorageSettings } from './backup/store';

export function getSelectedTheme(): import('../shared/plugin_types').ThemeSelection | null {
	return store.get('selectedTheme') ?? null;
}
export function setSelectedTheme(value: import('../shared/plugin_types').ThemeSelection | null): void {
	store.set('selectedTheme', value);
}
