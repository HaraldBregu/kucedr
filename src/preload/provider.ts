import { typedInvokeUnwrap } from '../shared/ipc_types';
import { ProviderStoreChannels } from '../shared/ipc_channels_definitions';
import type { ProviderApi } from './index.d';
import type {
	CustomModelsInput,
	ProviderCredentialKind,
	ProviderCredentialSaveInput,
	PluginProviderKind,
	PublicProvider,
} from '../shared/provider_types';

type SavedCredentialKind = Exclude<ProviderCredentialKind, 'search_engines'>;

/** Unique providers from catalog entries, overlaid with stored settings data. */
async function uniqueProvidersWithStored(
	entries: readonly { provider: PublicProvider }[],
	kind: SavedCredentialKind
): Promise<PublicProvider[]> {
	const stored = await provider.list(kind);
	const storedById = new Map(stored.map((entry) => [entry.id, entry]));
	const providersMap = new Map<string, PublicProvider>();
	entries.forEach((entry) => {
		const saved = storedById.get(entry.provider.id);
		providersMap.set(entry.provider.id, {
			...entry.provider,
			baseUrl: saved?.baseUrl || entry.provider.baseUrl,
		});
	});
	return Array.from(providersMap.values());
}

export const provider: ProviderApi = {
	get: (id: string, kind: SavedCredentialKind) => {
		return typedInvokeUnwrap(ProviderStoreChannels.get, id, kind);
	},
	set: (input: ProviderCredentialSaveInput) => {
		return typedInvokeUnwrap(ProviderStoreChannels.set, input);
	},
	remove: (id: string, kind: SavedCredentialKind) => {
		return typedInvokeUnwrap(ProviderStoreChannels.remove, id, kind);
	},
	list: (kind?: SavedCredentialKind) => {
		return kind
			? typedInvokeUnwrap(ProviderStoreChannels.list, kind)
			: typedInvokeUnwrap(ProviderStoreChannels.list);
	},
	listCustomModels: (input: CustomModelsInput) =>
		typedInvokeUnwrap(ProviderStoreChannels.listCustomModels, input),
	listModels: (providerId: string, refresh?: boolean) =>
		typedInvokeUnwrap(ProviderStoreChannels.listModels, providerId, refresh),
	listEnabledPlugins: () => typedInvokeUnwrap(ProviderStoreChannels.listEnabledPlugins),
	setPluginEnabled: (kind: PluginProviderKind, id: string, enabled: boolean) =>
		typedInvokeUnwrap(ProviderStoreChannels.setPluginEnabled, kind, id, enabled),
	login: (id: string) => typedInvokeUnwrap(ProviderStoreChannels.login, id),
	getModelProviders: async (): Promise<PublicProvider[]> => {
		const providers = await typedInvokeUnwrap(ProviderStoreChannels.listModelProviders);
		return uniqueProvidersWithStored(
			providers.map((provider) => ({ provider })),
			'models'
		);
	},
	getDatabaseProviders: async (): Promise<PublicProvider[]> => {
		return uniqueProvidersWithStored(await window.app.vectorDatabases(), 'databases');
	},
};
