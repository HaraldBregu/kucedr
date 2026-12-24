import type { CatalogModel } from '../../../shared/model_types';
import { findModel } from '../../models';
import { getProvider } from '../../settings_store';
import { phrase } from '../../phrase';

export function embeddingEndpoint(
	providerId: string,
	modelId: string
): { model: CatalogModel; url: string; apiKey: string } {
	const model = findModel(providerId, 'embedding', modelId);
	if (!model) throw new Error(phrase('embeddingModelMissing', { modelId }));
	const stored = getProvider(providerId);
	const apiKey = stored?.apiKey.trim() ?? '';
	const endpoint = model.metadata?.endpoint;
	const url = endpoint ? `${(model.url ?? '').replace(/\/$/, '')}${endpoint}` : (model.url ?? '');
	const rule = model.metadata?.baseUrlRule;
	if (!rule) return { model, url, apiKey };
	let base: URL | undefined;
	try {
		base = new URL(stored?.baseUrl ?? '');
	} catch {
		base = undefined;
	}
	if (!base || !new RegExp(rule.pattern, 'i').test(`${base.protocol}//${base.hostname}`)) {
		throw new Error(
			rule.example
				? phrase('embeddingBaseUrlExample', { name: model.provider.name, example: rule.example })
				: phrase('embeddingBaseUrl', { name: model.provider.name })
		);
	}
	return {
		model,
		url: `${base.origin}${url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '')}`,
		apiKey,
	};
}
