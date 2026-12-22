import fs from 'node:fs/promises';
import path from 'node:path';
import { dialog } from 'electron';
import type {
	AuthenticationType,
	ProviderCredentialKind,
	ProviderCredentialSaveInput,
	PluginProviderKind,
	StoredProvider,
} from '../../shared/provider_types';
import type { ProviderModel } from '../../shared/model_types';
import { AppChannels, ProviderStoreChannels } from '../../shared/ipc_channels_definitions';
import type { EventBus } from '../event_bus';
import type { AppRegistry } from '../apps/app_registry';
import { discoveryModels, loadProviders, loadVectorDatabases } from '../models';
import { loadStorages } from '../models';
import { getEnabledPluginProviders, setPluginProviderEnabled } from '../providers/providers_store';
import { deleteProvider, getProvider, listProviders, setProvider } from '../settings_store';
import { savePluginSettings } from '../plugins/plugins_save_settings';
import { savedProvider } from '../providers/saved';
import { endpoint } from '../providers/endpoint';
import { login } from '../providers/login';
import type { WindowContextManager } from '../window_context';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';
import type { LoggerService } from '../shared';
import { inputs } from './inputs';
import { atomicWrite } from '../shared/atomic_write';
import { userDataLocation } from '../shared/user_data_location';
import { CUSTOM_PROVIDER_ID } from '../../shared/providers/custom';

export interface ProviderStoreIpcDeps {
	windows: WindowContextManager;
	apps: AppRegistry;
	logger: Pick<LoggerService, 'info'>;
}

type SavedCredentialKind = Exclude<ProviderCredentialKind, 'search_engines'>;

const MODEL_LIST_BACKOFF_MS = 60 * 60 * 1000;

export class ProviderStoreIpc implements IpcModule<ProviderStoreIpcDeps> {
	readonly name = 'provider-store';
	private readonly failed = new Map<string, number>();

	register({ windows, apps, logger }: ProviderStoreIpcDeps, eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		registerQueryWithEvent(ProviderStoreChannels.get, (event, id, kind) => {
			trusted.assert(event);
			const normalizedId = this.id(id);
			const normalizedKind = this.kind(kind);
			const provider = getProvider(normalizedId, normalizedKind);
			return provider && savedProvider(provider);
		});
		registerQueryWithEvent(ProviderStoreChannels.list, (event, kind) => {
			trusted.assert(event);
			if (kind) {
				const normalizedKind = this.kind(kind);
				return listProviders(normalizedKind).map(savedProvider);
			}
			return listProviders().map(savedProvider);
		});
		registerQueryWithEvent(ProviderStoreChannels.listEnabledPlugins, (event) => {
			trusted.assert(event);
			return getEnabledPluginProviders();
		});
		registerCommandWithEvent(ProviderStoreChannels.setPluginEnabled, (event, kind, id, enabled) => {
			trusted.assert(event);
			if (kind !== 'database' && kind !== 'storage')
				throw new Error('Invalid plugin provider kind.');
			if (typeof id !== 'string' || typeof enabled !== 'boolean')
				throw new Error('Invalid plugin provider state.');
			const catalog = kind === 'database' ? loadVectorDatabases() : loadStorages();
			if (!catalog.some((entry) => `${entry.provider.id}/${entry.id}` === id)) {
				throw new Error('Unknown plugin provider.');
			}
			return setPluginProviderEnabled(kind as PluginProviderKind, id, enabled);
		});
		registerCommandWithEvent(ProviderStoreChannels.set, (event, value) => {
			const window = trusted.assert(event);
			const input = this.credential(value);
			const save = () => {
				const provider = this.catalogProvider(input.kind, input.id, input.apiKey, input.baseUrl);
				const plugin = this.keyPlugin(input.kind, input.id);
				if (!plugin) return savedProvider(setProvider(provider, input.kind));
				savePluginSettings(plugin, { apiKey: input.apiKey });
				deleteProvider(input.id, input.kind);
				if (input.baseUrl) setProvider({ ...provider, apiKey: '' }, input.kind);
				return savedProvider(provider);
			};
			if (!input.baseUrl || endpoint(input.baseUrl) !== 'warn') return save();
			return dialog
				.showMessageBox(window, {
					type: 'warning',
					buttons: ['Cancel', 'Use anyway'],
					cancelId: 0,
					defaultId: 0,
					noLink: true,
					message: `Connect to ${new URL(input.baseUrl).host} without encryption?`,
					detail:
						'This endpoint uses http://, so your API key, your messages and the replies travel unencrypted and anyone on the same network can read them. Use it only on a network you trust.',
				})
				.then((answer) => (answer.response === 1 ? save() : undefined));
		});
		registerCommandWithEvent(ProviderStoreChannels.login, async (event, id) => {
			trusted.assert(event);
			const provider = loadProviders().find((entry) => entry.id === this.id(id));
			if (provider?.authentication !== 'eulogin' || !provider.authorizeUrl || !provider.tokenUrl)
				throw new Error('This provider has no sign-in.');
			const apiKey = await login(provider.authorizeUrl, provider.tokenUrl, logger);
			return savedProvider(
				setProvider({ id: provider.id, name: provider.name, apiKey, baseUrl: provider.baseUrl }, 'models')
			);
		});
		registerCommandWithEvent(ProviderStoreChannels.remove, (event, id, kind) => {
			trusted.assert(event);
			const normalizedId = this.id(id);
			const normalizedKind = this.kind(kind);
			const plugin = this.keyPlugin(normalizedKind, normalizedId);
			if (plugin) savePluginSettings(plugin, { apiKey: null });
			deleteProvider(normalizedId, normalizedKind);
		});
		registerQueryWithEvent(ProviderStoreChannels.listCustomModels, async (event, value) => {
			trusted.assert(event);
			return this.listCustomModels(value);
		});
		registerQueryWithEvent(ProviderStoreChannels.listModels, async (event, providerId, refresh) => {
			trusted.assert(event);
			const models = await this.listModels(providerId, refresh);
			if (refresh === true) eventBus.broadcast(AppChannels.modelsChanged);
			return models;
		});
		registerQueryWithEvent(ProviderStoreChannels.listModelProviders, (event) => {
			trusted.assert(event);
			return [...loadProviders()];
		});
	}

	private credential(value: unknown): ProviderCredentialSaveInput {
		const record = this.record(value);
		const kind = this.kind(record.kind);
		const id = this.id(record.id);
		if (id === CUSTOM_PROVIDER_ID && kind !== 'models')
			throw new Error('Custom providers support models only.');
		const stored = getProvider(id, kind);
		const editable =
			kind === 'models'
				? loadProviders().find((entry) => entry.id === id && entry.baseUrlSetting)
				: undefined;
		const typed = editable ? (record.baseUrl ?? stored?.baseUrl) : record.baseUrl;
		const baseUrl =
			id === CUSTOM_PROVIDER_ID || (editable && typed && typed !== editable.baseUrl)
				? this.baseUrl(typed)
				: undefined;
		const entered = typeof record.apiKey === 'string' ? record.apiKey.trim() : '';
		const apiKey =
			entered || (stored && (!baseUrl || stored.baseUrl === baseUrl) ? stored.apiKey : '');
		if (!apiKey && stored?.apiKey) throw new Error('Enter the API key again to change the base URL.');
		if (!apiKey || apiKey.length > 16_384) throw new Error('The provider API key is invalid.');
		return baseUrl ? { kind, id, apiKey, baseUrl } : { kind, id, apiKey };
	}

	private keyPlugin(kind: SavedCredentialKind, id: string): string | undefined {
		if (kind !== 'models') return undefined;
		const provider = loadProviders().find((entry) => entry.id === id);
		return provider?.settings?.some((setting) => setting.key === 'apiKey')
			? provider.plugin?.id
			: undefined;
	}

	private catalogProvider(
		kind: SavedCredentialKind,
		id: string,
		apiKey: string,
		baseUrl?: string
	): StoredProvider {
		if (id === CUSTOM_PROVIDER_ID) {
			if (!baseUrl) throw new Error('Custom provider configuration is invalid.');
			return { id, name: 'Custom model provider', apiKey, baseUrl };
		}
		if (kind === 'models') {
			const provider = loadProviders().find((entry) => entry.id === id);
			if (!provider) throw new Error('Unknown provider.');
			return { id, name: provider.name, apiKey, baseUrl: baseUrl ?? provider.baseUrl };
		}
		const services = loadVectorDatabases().filter((entry) => entry.provider.id === id);
		const service = services[0];
		if (!service) throw new Error('Unknown database provider.');
		if (
			!services.some((entry) =>
				getEnabledPluginProviders().database.includes(`${entry.provider.id}/${entry.id}`)
			)
		) {
			throw new Error('Enable this database in Plugins before configuring it.');
		}
		return {
			id,
			name: service.provider.name,
			apiKey,
			baseUrl: service.url ?? service.provider.baseUrl,
		};
	}

	private baseUrl(value: unknown): string {
		const baseUrl = typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
		if (!baseUrl || baseUrl.length > 2_048) throw new Error('The provider base URL is invalid.');
		try {
			const url = new URL(baseUrl);
			if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error();
		} catch {
			throw new Error('The provider base URL is invalid.');
		}
		if (endpoint(baseUrl) === 'refuse')
			throw new Error(
				'A custom endpoint must use https://, unless it is on this machine or the local network. Enter a machine on your network by its IP address or .local name.'
			);
		return baseUrl;
	}

	private async listCustomModels(value: unknown): Promise<string[]> {
		const record = this.record(value);
		const stored = record.id === undefined ? undefined : getProvider(this.id(record.id), 'models');
		if (record.id !== undefined && !stored) throw new Error('Unknown provider.');
		const baseUrl = this.baseUrl(stored ? stored.baseUrl : record.baseUrl);
		if (!stored && endpoint(baseUrl) === 'warn')
			throw new Error('Save the custom endpoint before listing its models.');
		const url = new URL('models', `${baseUrl}/`);
		const apiKey = stored
			? stored.apiKey
			: typeof record.apiKey === 'string'
				? record.apiKey.trim()
				: '';
		const signal = AbortSignal.timeout(10_000);
		let response: Response;
		try {
			response = await fetch(url.toString(), {
				signal,
				headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
			});
		} catch {
			return [];
		}
		if (!response.ok) throw new Error('Could not load models from the custom provider.');
		const body = (await response.json()) as { data?: unknown };
		if (!Array.isArray(body.data))
			throw new Error('The custom provider returned an invalid model list.');
		return [
			...new Set(
				body.data
					.map((entry) =>
						entry && typeof entry === 'object' ? (entry as { id?: unknown }).id : ''
					)
					.filter(
						(id): id is string => typeof id === 'string' && id.trim().length > 0 && id.length <= 256
					)
					.map((id) => id.trim())
			),
		].sort((left, right) => left.localeCompare(right));
	}

	private async listModels(providerId: unknown, refresh: unknown): Promise<ProviderModel[]> {
		const id = this.id(providerId);
		const file = path.join(userDataLocation(), 'cache', 'models', `${id}.json`);
		if (refresh !== true) {
			const cached: unknown = await fs
				.readFile(file, 'utf8')
				.then((text) => JSON.parse(text))
				.catch(() => undefined);
			if (Array.isArray(cached)) return cached as ProviderModel[];
		}
		// ponytail: in-memory back-off, so it resets at each launch.
		if (refresh !== true && Date.now() - (this.failed.get(id) ?? 0) < MODEL_LIST_BACKOFF_MS) return [];
		const models = await this.fetchModels(id).catch((error: unknown) => {
			this.failed.set(id, Date.now());
			throw error;
		});
		this.failed.delete(id);
		await fs.mkdir(path.dirname(file), { recursive: true });
		await atomicWrite(file, JSON.stringify(models));
		return models;
	}

	private async fetchModels(id: string): Promise<ProviderModel[]> {
		const provider = loadProviders().find((entry) => entry.id === id);
		if (!provider?.modelsUrl) throw new Error('This provider has no live model list.');
		const { modelsUrl, modelUrl } = provider;
		const { discoveryInputs } = provider;
		const typed = await Promise.all(
			discoveryModels(id)
				.filter((entry) => entry.type !== 'llm' && entry.discoveryUrl)
				.map(async (entry) =>
					(await this.fetchModelList(entry.discoveryUrl!).catch(() => [])).flatMap((item): ProviderModel[] => {
						const modelId = (item as { id?: unknown } | null)?.id;
						if (typeof modelId !== 'string' || !modelId.trim() || modelId.length > 256) return [];
						return [
							{
								id: modelId,
								discovered: true,
								type: entry.type,
								name: modelId,
								...(entry.apiTypes ? { apiTypes: entry.apiTypes } : {}),
								...(entry.metadata
									? {
											metadata: {
												...entry.metadata,
												documentationUrl: modelUrl?.replace('{id}', modelId) ?? entry.metadata.documentationUrl,
											},
										}
									: {}),
							},
						];
					})
				)
		);
		const chat = (await this.fetchModelList(modelsUrl, getProvider(id, 'models')?.apiKey, provider.authentication))
			.flatMap((entry): ProviderModel[] => {
				const model = (entry ?? {}) as {
					id?: unknown;
					name?: unknown;
					context_length?: unknown;
					context_window?: unknown;
					supported_parameters?: unknown;
					default_parameters?: unknown;
					reasoning?: unknown;
					architecture?: { output_modalities?: unknown };
					pricing?: { parameters?: Record<string, unknown> };
				};
				const outputs = model.architecture?.output_modalities;
				if (typeof model.id !== 'string' || !model.id.trim() || model.id.length > 256) return [];
				if (Array.isArray(outputs) && !outputs.includes('text')) return [];
				if (model.pricing?.parameters?.output_cost_per_image_token !== undefined) return [];
				const context = model.context_length ?? model.context_window;
				const contextWindow = typeof context === 'number' && context > 0 ? context : undefined;
				return [
					{
						id: model.id,
						discovered: true,
						name: typeof model.name === 'string' && model.name.trim() ? model.name : model.id,
						metadata: {
							documentationUrl: modelUrl?.replace('{id}', model.id) ?? modelsUrl,
							promptAttachments: [],
							inputs: discoveryInputs ? inputs(model, discoveryInputs) : {},
							...(discoveryInputs ? { documentationStatus: 'verified' as const } : {}),
							...(contextWindow ? { contextWindow } : {}),
						},
					},
				];
			})
			.sort((left, right) => left.name.localeCompare(right.name));
		return [...chat, ...typed.flat()];
	}

	private async fetchModelList(
		url: string,
		apiKey?: string,
		authentication?: AuthenticationType
	): Promise<unknown[]> {
		const response = await fetch(url, {
			signal: AbortSignal.timeout(10_000),
			headers: !apiKey
				? {}
				: authentication === 'eulogin'
					? { Cookie: `session_id=${apiKey}` }
					: { Authorization: `Bearer ${apiKey}` },
		});
		if (!response.ok)
			throw new Error(
				`Could not load models from the provider (HTTP ${response.status}: ${(await response.text()).slice(0, 200)}).`
			);
		const body = (await response.json()) as unknown;
		const list = Array.isArray(body) ? body : (body as { data?: unknown } | null)?.data;
		if (!Array.isArray(list)) throw new Error('The provider returned an invalid model list.');
		return list;
	}

	private kind(value: unknown): SavedCredentialKind {
		if (value === 'models' || value === 'databases') return value;
		throw new Error('The provider kind is invalid.');
	}

	private id(value: unknown): string {
		const id = typeof value === 'string' ? value.trim().toLowerCase() : '';
		if (!/^[a-z0-9][a-z0-9._-]{0,127}$/.test(id)) {
			throw new Error('The provider identifier is invalid.');
		}
		return id;
	}

	private record(value: unknown): Record<string, unknown> {
		if (!value || typeof value !== 'object' || Array.isArray(value)) {
			throw new Error('The provider credential input is invalid.');
		}
		return value as Record<string, unknown>;
	}
}
