import path from 'node:path';
import { existsSync, readdirSync, readFileSync, watch } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
	normalizeProviderId,
	type CatalogEntryWebSearch,
	type CatalogService,
	type CatalogStorage,
	type CatalogWebSearch,
	type ProviderManifest,
	type PublicProvider,
} from '../shared/provider_types';
import { modelContextWindow } from '../shared/model_context';
import type {
	CatalogModel,
	ModelCapability,
	ProviderModel,
	SpeechToTextApiType,
} from '../shared/model_types';
import { userDataLocation } from './shared/user_data_location';
import { parseProviderManifest } from '../shared/providers/validation';
import { resolveMcpEndpoint } from './mcp/endpoint';
import { pluginProviders } from './plugins/plugins_providers';
import type { PluginSource } from '../shared/plugin_types';
import { LOCAL_FILE_URL } from '../shared/schemes';

/** A discovery-only manifest entry: it serves any model its `discoveryUrl` lists. */
export type DiscoveryModel = CatalogModel & { readonly discoveryUrl?: string };

interface Catalog {
	readonly providers: readonly PublicProvider[];
	readonly models: readonly CatalogModel[];
	readonly discoveries: readonly DiscoveryModel[];
	readonly vectorDatabases: readonly CatalogService[];
	readonly webSearches: readonly CatalogWebSearch[];
	readonly mcps: readonly CatalogService[];
	readonly storages: readonly CatalogStorage[];
}

let cache: Catalog | undefined;
let watching = false;

function loadCatalog(): Catalog {
	// ponytail: without a watcher there is no safe cache — read fresh every call
	if (!watching) return readCatalog();
	if (!cache) cache = readCatalog();
	return cache;
}

/** Every model in Kucedr's local provider catalog, each carrying the provider that serves it. */
export function loadModels(): readonly CatalogModel[] {
	return loadCatalog().models;
}

/** Every vector database across bundled, plugin, and ~/.kucedr/providers manifests. */
export function loadVectorDatabases(): readonly CatalogService[] {
	return loadCatalog().vectorDatabases;
}

/** Every web search provider across ~/.kucedr/providers/<id>/manifest.json. */
export function loadWebSearches(): readonly CatalogWebSearch[] {
	return loadCatalog().webSearches;
}

/** Every MCP service across bundled and local provider manifests. */
export function loadMcps(): readonly CatalogService[] {
	return loadCatalog().mcps.map((service) => ({
		...service,
		url: service.url ? resolveMcpEndpoint(service.url) : service.url,
	}));
}

export function loadStorages(): readonly CatalogStorage[] {
	return loadCatalog().storages;
}

export function refreshProviderCatalog(): void {
	cache = undefined;
}

/** Keep the local provider catalog in sync; onChange fires after edits settle. */
export function watchModels(onChange: () => void): void {
	if (watching) return;
	try {
		let timer: NodeJS.Timeout | undefined;
		watch(providersDir(), { recursive: true }, () => {
			refreshProviderCatalog();
			clearTimeout(timer);
			timer = setTimeout(onChange, 100);
		}).on('error', () => {
			watching = false;
		});
		watching = true;
	} catch {
		// ponytail: watcher unavailable → loadModels() keeps reading fresh
	}
}

export function modelsFor(type: ModelCapability): CatalogModel[] {
	return loadModels().filter((model) => model.type === type);
}

export function findModel(
	providerId: string,
	type: ModelCapability,
	modelId: string
): CatalogModel | undefined {
	const normalized = normalizeProviderId(providerId);
	const id = modelId.trim();
	const model = loadModels().find(
		(model) => model.provider.id === normalized && model.type === type && model.id === id
	);
	if (model || !id || type === 'llm') return model;
	const discovery = discoveryModel(normalized, type);
	return discovery && { ...discovery, id, name: id, discovered: true };
}

/** A provider's discovery-only entry for a capability; any model id it lists runs through it. */
export function discoveryModel(providerId: string, type: ModelCapability): DiscoveryModel | undefined {
	const normalized = normalizeProviderId(providerId);
	return loadCatalog().discoveries.find(
		(model) => model.provider.id === normalized && model.type === type
	);
}

export function discoveryModels(providerId: string): readonly DiscoveryModel[] {
	const normalized = normalizeProviderId(providerId);
	return loadCatalog().discoveries.filter((model) => model.provider.id === normalized);
}

/** One record per provider, derived from the models they serve. */
export function loadProviders(): readonly PublicProvider[] {
	return loadCatalog().providers;
}

export function providerModels(providerId: string, type: ModelCapability): ProviderModel[] {
	const normalized = normalizeProviderId(providerId);
	return loadModels()
		.filter((model) => model.provider.id === normalized && model.type === type)
		.map(toProviderModel);
}

export function providerIdsFor(type: ModelCapability): string[] {
	return [...new Set(modelsFor(type).map((model) => model.provider.id))];
}

export function supportsCapability(providerId: string, type: ModelCapability): boolean {
	const normalized = normalizeProviderId(providerId);
	return (
		loadModels().some((model) => model.provider.id === normalized && model.type === type) ||
		discoveryModel(normalized, type) !== undefined
	);
}

/** Provider marked `default` for a capability, else the first one declaring it. */
export function defaultProviderId(type: ModelCapability): string | undefined {
	const models = modelsFor(type);
	return (models.find((model) => model.default) ?? models[0])?.provider.id;
}

export function speechToTextBaseUrl(providerId: string): string {
	const model = modelsFor('speech-to-text').find(
		(entry) => entry.provider.id === normalizeProviderId(providerId)
	);
	if (!model) throw new Error(`No speech-to-text entry for provider: ${providerId}`);
	return model.url ?? '';
}

export function speechToTextSampleRate(providerId: string): number | undefined {
	return modelsFor('speech-to-text').find(
		(entry) => entry.provider.id === normalizeProviderId(providerId)
	)?.sampleRate;
}

export function speechToTextApiTypes(
	providerId: string,
	modelId: string
): readonly SpeechToTextApiType[] {
	return findModel(providerId, 'speech-to-text', modelId)?.apiTypes ?? [];
}

export function supportsSpeechToTextApiType(
	providerId: string,
	modelId: string,
	apiType: SpeechToTextApiType
): boolean {
	return speechToTextApiTypes(providerId, modelId).includes(apiType);
}

export function realtimeSpeechToTextModelId(providerId: string): string {
	const normalized = normalizeProviderId(providerId);
	const model = modelsFor('speech-to-text').find(
		(entry) => entry.provider.id === normalized && entry.realtime
	);
	if (!model) throw new Error(`No realtime speech-to-text model for provider: ${providerId}`);
	return model.id;
}

export function isRealtimeSpeechToTextModel(providerId: string, modelId: string): boolean {
	return findModel(providerId, 'speech-to-text', modelId)?.realtime === true;
}

function toProviderModel(model: CatalogModel): ProviderModel {
	return {
		id: model.id,
		name: model.name,
		...(model.apiTypes ? { apiTypes: model.apiTypes } : {}),
		...(model.realtime ? { realtime: model.realtime } : {}),
		...(model.metadata ? { metadata: model.metadata } : {}),
	};
}

function compareByName<T extends { id: string; name: string }>(left: T, right: T): number {
	return left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
}

function toModelCapability(type: string): ModelCapability | undefined {
	const capabilities: Record<string, ModelCapability> = {
		'large-language-model': 'llm',
		'research-chat-model': 'research-chat',
		'speech-to-text-model': 'speech-to-text',
		'text-to-speech-model': 'text-to-speech',
		'realtime-voice-model': 'realtime-voice',
		'text-to-image-model': 'text-to-image',
		'text-to-video-model': 'text-to-video',
		'text-to-audio-model': 'text-to-audio',
		'embedding-model': 'embedding',
		'decision-model': 'decision',
		'code-completion-model': 'code-completion',
		'coding-agent-model': 'coding-agent',
	};
	return capabilities[type];
}

function iconUrl(providerDir: string, iconPath: string | undefined): string | undefined {
	if (!iconPath) return undefined;
	const filePath = path.resolve(providerDir, iconPath.replace(/^\/+/, ''));
	if (!filePath.startsWith(`${providerDir}${path.sep}`) || !existsSync(filePath)) return undefined;
	return new URL(pathToFileURL(filePath).pathname, LOCAL_FILE_URL).toString();
}

function toPublicProvider(
	entry: ProviderManifest,
	providerDir: string,
	plugin: PluginSource | undefined
): PublicProvider {
	const baseUrl =
		entry.baseUrl ??
		[...(entry.models ?? []), ...(entry.mcp_servers ?? []), ...(entry.vector_databases ?? [])].find(
			(service) => service.url?.startsWith('http')
		)?.url ??
		'';
	const chatDiscovery = entry.models?.filter(
		(model) => model.discoveryOnly && model.type === 'large-language-model'
	);
	const discoveryModel = chatDiscovery?.find((model) => model.metadata?.discoveryInputs);
	const discoveryInputs = discoveryModel?.metadata?.discoveryInputs;
	const discoveryMetadata = chatDiscovery?.[0]?.metadata;
	const iconDarkUrl = iconUrl(providerDir, entry.icon_dark_url);
	const iconLightUrl = iconUrl(providerDir, entry.icon_light_url);
	return {
		id: entry.providerId,
		name: entry.providerName,
		baseUrl,
		...(entry.authentication ? { authentication: entry.authentication } : {}),
		...(entry.apiKeyUrl ? { apiKeyUrl: entry.apiKeyUrl } : {}),
		...(entry.modelsUrl ? { modelsUrl: entry.modelsUrl } : {}),
		...(entry.modelUrl ? { modelUrl: entry.modelUrl } : {}),
		...(entry.authorizeUrl ? { authorizeUrl: entry.authorizeUrl } : {}),
		...(entry.tokenUrl ? { tokenUrl: entry.tokenUrl } : {}),
		...(discoveryInputs ? { discoveryInputs, discoveryLabel: discoveryModel?.name } : {}),
		...(discoveryMetadata ? { discoveryMetadata } : {}),
		...(iconDarkUrl ? { iconDarkUrl } : {}),
		...(iconLightUrl ? { iconLightUrl } : {}),
		...(entry.iconFullBleed ? { iconFullBleed: true } : {}),
		...(entry.order !== undefined ? { order: entry.order } : {}),
		...(entry.website ? { website: entry.website } : {}),
		...(entry.retention ? { retention: entry.retention } : {}),
		...(entry.baseUrlSetting ? { baseUrlSetting: entry.baseUrlSetting } : {}),
		...(plugin ? { plugin } : {}),
		...(entry.settings ? { settings: entry.settings } : {}),
	};
}

export function providersDir(): string {
	return path.join(userDataLocation(), 'providers');
}

function readCatalog(): Catalog {
	const providers: PublicProvider[] = [];
	const models: CatalogModel[] = [];
	const discoveries: DiscoveryModel[] = [];
	const vectorDatabases: CatalogService[] = [];
	const webSearches: CatalogWebSearch[] = [];
	const mcps: CatalogService[] = [];
	const storages: CatalogStorage[] = [];
	const manifests = new Map<
		string,
		{ entry: ProviderManifest; providerDir: string; plugin?: PluginSource }
	>();

	// Built-in providers are plugins; ~/.kucedr/providers loads last so user overrides win.
	const userDir = providersDir();
	const sources: { providerDir: string; read: () => unknown; plugin?: PluginSource }[] = [
		...pluginProviders().map(({ directory, manifest, plugin }) => ({
			providerDir: directory,
			read: () => manifest,
			plugin,
		})),
		...(existsSync(userDir) ? readdirSync(userDir, { withFileTypes: true }) : [])
			.filter((dirent) => dirent.isDirectory())
			.map((dirent) => {
				const providerDir = path.join(userDir, dirent.name);
				return {
					providerDir,
					read: () => JSON.parse(readFileSync(path.join(providerDir, 'manifest.json'), 'utf-8')),
				};
			}),
	];
	for (const { providerDir, read, plugin } of sources) {
		try {
			const entry = parseProviderManifest(read());
			if (!entry) continue;
			const previous = manifests.get(normalizeProviderId(entry.providerId))?.entry;
			const models = entry.models?.map((model) => {
				const defaults = previous?.models?.find(
					(item) => item.id === model.id && item.type === model.type
				)?.metadata;
				if (!model.metadata || !defaults) return model;
				return {
					...model,
					metadata: {
						...model.metadata,
						contextWindow:
							modelContextWindow(model.metadata) === undefined
								? defaults.contextWindow
								: model.metadata.contextWindow,
						maxInputTokens:
							model.metadata.maxInputTokens ??
							(model.metadata.inputs.max_input_tokens ||
							model.metadata.inputs.input_token_limit ||
							model.metadata.inputs.maximum_input_tokens
								? undefined
								: defaults.maxInputTokens),
						contextWindowDocumentationUrl:
							model.metadata.contextWindowDocumentationUrl ??
							defaults.contextWindowDocumentationUrl,
					},
				};
			});
			manifests.set(normalizeProviderId(entry.providerId), {
				entry: { ...entry, models },
				providerDir,
				plugin,
			});
		} catch {
			// ponytail: a provider dir mid-edit (malformed JSON) drops out until fixed
		}
	}

	for (const { entry, providerDir, plugin } of manifests.values()) {
		const provider = toPublicProvider(entry, providerDir, plugin);
		if (entry.models?.length || entry.modelsUrl) providers.push(provider);
		for (const model of entry.models ?? []) {
			const type = toModelCapability(model.type);
			if (type) (model.discoveryOnly ? discoveries : models).push({ ...model, type, provider });
		}
		vectorDatabases.push(
			...(entry.vector_databases ?? []).map((database) => ({
				...database,
				type: 'vector',
				provider,
			}))
		);
		webSearches.push(
			...(entry.web_search ?? []).map(
				(search): CatalogEntryWebSearch & { provider: PublicProvider } => ({
					...search,
					type: 'SEARCH_ENGINE',
					provider,
				})
			)
		);
		mcps.push(
			...(entry.mcp_servers ?? []).map((service) => ({
				...service,
				type: 'mcp',
				provider,
				iconDarkUrl: iconUrl(providerDir, service.icon_dark_url) ?? provider.iconDarkUrl,
				iconLightUrl: iconUrl(providerDir, service.icon_light_url) ?? provider.iconLightUrl,
			}))
		);
		if (entry.storage) storages.push({ ...entry.storage, provider });
	}

	return {
		providers: providers.sort(compareByName),
		models: models.sort(compareByName),
		discoveries,
		vectorDatabases: vectorDatabases.sort(compareByName),
		webSearches: webSearches.sort(compareByName),
		mcps: mcps.sort(compareByName),
		storages: storages.sort(compareByName),
	};
}
