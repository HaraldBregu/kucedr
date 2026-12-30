import { normalizeProviderId } from '../../../shared/provider_types';
import type { VideoRequest, VideoResult } from '../../../shared/video_types';
import {
	defaultProviderId,
	findModel,
	loadProviders,
	providerModels,
	supportsCapability,
} from '../../models';
import { getProvider } from '../../settings_store';
import {
	generateVideo,
	VideoProviderAuthError,
	VideoProviderRequestError,
	VideoProviderUnsupportedError,
} from '../adapters/ttv';
import { getModelId, getProviderId, resolveOptions } from '../selection';
import { phrase } from '../../phrase';

export async function createVideo(
	request: VideoRequest,
	signal?: AbortSignal
): Promise<VideoResult> {
	const prompt = request.prompt?.trim();
	if (!prompt) throw new VideoProviderRequestError('Prompt is required.');

	const providerId = resolveProviderId(
		request.providerId ?? getProviderId('video') ?? defaultProviderId('text-to-video') ?? ''
	);
	const chosen = normalizeProviderId(getProviderId('video') ?? '') === providerId ? getModelId('video') : undefined;
	const modelId = resolveModelId(providerId, request.modelId ?? chosen);
	const apiKey = resolveApiKey(providerId);
	const model = findModel(providerId, 'text-to-video', modelId);
	if (!model)
		throw new VideoProviderUnsupportedError(phrase('videoUnknownModel', { providerId, modelId }));
	const stored = getProvider(providerId);
	const baseUrl =
		stored?.baseUrl && stored.baseUrl !== model.provider.baseUrl ? stored.baseUrl : model.url;
	return generateVideo({
		model: { ...model, url: baseUrl },
		apiKey,
		prompt,
		options: resolveOptions('video', providerId, modelId, request.options),
		signal,
	});
}

function resolveProviderId(providerId: string): string {
	const normalized = normalizeProviderId(providerId);
	if (!supportsCapability(normalized, 'text-to-video')) {
		throw new VideoProviderUnsupportedError(
			`Text-to-video provider is not supported: ${normalized}`
		);
	}
	return normalized;
}

function resolveModelId(providerId: string, modelId: string | undefined): string {
	if (modelId?.trim()) return modelId.trim();
	const fallback = providerModels(providerId, 'text-to-video')[0]?.id;
	if (!fallback) {
		throw new VideoProviderUnsupportedError(
			`No text-to-video models available for provider: ${providerId}`
		);
	}
	return fallback;
}

function resolveApiKey(providerId: string): string {
	const stored = getProvider(providerId);
	const apiKey = stored?.apiKey.trim() ?? '';
	if (!apiKey) {
		const defaults = loadProviders().find((provider) => provider.id === providerId);
		throw new VideoProviderAuthError(
			`${stored?.name || defaults?.name || providerId} API key not configured.`
		);
	}
	return apiKey;
}
