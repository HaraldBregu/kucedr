import { findModel, loadProviders } from '../../../models';
import { normalizeProviderId } from '../../../../shared/provider_types';
import { endpoint } from '../../../providers/endpoint';
import type { LlmProviderSpec } from './llm_types';
import { CUSTOM_PROVIDER_ID } from '../../../../shared/providers/custom';

export function url(provider: LlmProviderSpec, modelId: string): string | undefined {
	if (provider.id === CUSTOM_PROVIDER_ID && endpoint(provider.baseURL ?? '') === 'refuse')
		throw new Error(
			'The custom endpoint must use https:// unless it is on this machine or the local network. Change it in Settings, Providers.'
		);
	const model = findModel(provider.id, 'llm', modelId)?.url;
	const normalized = normalizeProviderId(provider.id);
	const base = loadProviders().find((entry) => entry.id === normalized)?.baseUrl;
	return model && (!provider.baseURL || provider.baseURL === base) ? model : provider.baseURL;
}
