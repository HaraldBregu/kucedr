import {
	normalizeProviderId,
	type CatalogService,
	type CatalogStorage,
	type CatalogWebSearch,
	type PublicProvider,
} from '@shared/provider_types';
import type {
	CatalogModel,
	ModelCapability,
	ProviderModel,
	SpeechToTextApiType,
} from '@shared/model_types';
import { mergeModels } from './merge-models';

let catalog: readonly CatalogModel[] = [];
let modelProviders: readonly PublicProvider[] = [];
let databaseCatalog: readonly CatalogService[] = [];
let webSearchCatalog: readonly CatalogWebSearch[] = [];
let mcpCatalog: readonly CatalogService[] = [];
let storageCatalog: readonly CatalogStorage[] = [];

export async function loadCatalog(): Promise<void> {
	[catalog, modelProviders, databaseCatalog, webSearchCatalog, mcpCatalog, storageCatalog] =
		await Promise.all([
			window.app.models(),
			window.provider.getModelProviders(),
			window.app.vectorDatabases(),
			window.services.list(),
			window.app.mcps(),
			window.app.storages(),
		]);
}

export async function loadModels(): Promise<void> {
	const [, credentials] = await Promise.all([loadCatalog(), window.provider.list('models')]);
	const saved = new Set(credentials.filter((entry) => entry.saved).map((entry) => entry.id));
	const liveModels = await Promise.all(
		modelProviders
			.filter(
				(provider) =>
					provider.modelsUrl && (provider.authentication === 'none' || saved.has(provider.id))
			)
			.map(async (provider) =>
				(await window.provider.listModels(provider.id).catch(() => [])).map(
					(model): CatalogModel => ({ ...model, type: model.type ?? 'llm', location: 'remote', provider })
				)
			)
	);
	catalog = mergeModels(catalog, liveModels.flat(), (model) =>
		JSON.stringify([model.provider.id, model.type, model.id])
	);
}

export function models(): readonly CatalogModel[] {
	return catalog;
}

export function modelsFor(type: ModelCapability): CatalogModel[] {
	return catalog.filter((model) => model.type === type);
}

function uniqueProviders(entries: readonly { provider: PublicProvider }[]): PublicProvider[] {
	const unique = new Map<string, PublicProvider>();
	for (const entry of entries) {
		if (!unique.has(entry.provider.id)) unique.set(entry.provider.id, entry.provider);
	}
	return [...unique.values()];
}

/** One record per provider, derived from the models they serve. */
export function providers(): readonly PublicProvider[] {
	return modelProviders;
}

export function vectorDatabases(): readonly CatalogService[] {
	return databaseCatalog;
}

export function storages(): readonly CatalogStorage[] {
	return storageCatalog;
}

/** One record per provider, derived from the databases they serve. */
export function databaseProviders(): readonly PublicProvider[] {
	return uniqueProviders(databaseCatalog);
}

export function webSearches(): readonly CatalogWebSearch[] {
	return webSearchCatalog;
}

/** One record per provider, derived from the web search catalog. */
export function searchProviders(): readonly PublicProvider[] {
	return uniqueProviders(webSearchCatalog);
}

export function mcps(): readonly CatalogService[] {
	return mcpCatalog;
}

export function mcpProviders(): readonly PublicProvider[] {
	return uniqueProviders(mcpCatalog);
}

export function providerIdsFor(type: ModelCapability): string[] {
	return [...new Set(modelsFor(type).map((model) => model.provider.id))];
}

export function providerModels(providerId: string, type: ModelCapability): ProviderModel[] {
	const normalized = normalizeProviderId(providerId);
	return catalog
		.filter((model) => model.provider.id === normalized && model.type === type)
		.map((model) => ({
			id: model.id,
			name: model.name,
			...(model.discovered ? { discovered: true } : {}),
			...(model.metadata ? { metadata: model.metadata } : {}),
			...(model.apiTypes ? { apiTypes: model.apiTypes } : {}),
			...(model.realtime ? { realtime: model.realtime } : {}),
		}));
}

/** Manifest models first (the defaults), then those fetched from the manifest's `modelsUrl`. */
export async function liveProviderModels(
	providerId: string,
	fallback: ProviderModel[]
): Promise<ProviderModel[]> {
	const provider = providers().find((item) => item.id === providerId);
	if (!provider?.modelsUrl) return fallback;
	const models = await window.provider.listModels(providerId).catch(() => []);
	catalog = mergeModels(catalog, models.map((model): CatalogModel => ({ ...model, type: model.type ?? 'llm', location: 'remote', provider })), (model) =>
		JSON.stringify([model.provider.id, model.type, model.id])
	);
	return mergeModels(fallback, models.filter((model) => !model.type));
}

/** Provider marked `default` for a capability, else the first one declaring it. */
export function defaultProviderId(type: ModelCapability): string | undefined {
	const typed = modelsFor(type);
	return (typed.find((model) => model.default) ?? typed[0])?.provider.id;
}

function findModel(providerId: string, modelId: string): CatalogModel | undefined {
	const normalized = normalizeProviderId(providerId);
	const id = modelId.trim();
	return catalog.find(
		(model) =>
			model.provider.id === normalized && model.type === 'speech-to-text' && model.id === id
	);
}

export function speechToTextApiTypes(
	providerId: string,
	modelId: string
): readonly SpeechToTextApiType[] {
	return findModel(providerId, modelId)?.apiTypes ?? [];
}

export function supportsSpeechToTextApiType(
	providerId: string,
	modelId: string,
	apiType: SpeechToTextApiType
): boolean {
	return speechToTextApiTypes(providerId, modelId).includes(apiType);
}

export function isRealtimeSpeechToTextModel(providerId: string, modelId: string): boolean {
	return findModel(providerId, modelId)?.realtime === true;
}
