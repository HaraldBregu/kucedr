import type OpenAI from 'openai';
import { openaiClient } from '../../../shared/openai_client';
import { ImageProviderAuthError, ImageProviderRequestError } from './tti_errors';
import { detectMimeType, fetchImageAsBase64 } from './tti_shared';
import type { ImageAdapter, ImageProviderSpec } from './tti_types';
import { phrase } from '../../../phrase';

export function createSdkImageAdapter(spec: ImageProviderSpec): ImageAdapter {
	if (!spec.apiKey) throw new ImageProviderAuthError(phrase('apiKeyMissing', { provider: spec.name }));
	const client = openaiClient({ apiKey: spec.apiKey, baseURL: spec.baseURL, maxRetries: 0 });

	return {
		async generate(request) {
			let response: OpenAI.Images.ImagesResponse;
			try {
				response = await client.images.generate(
					{
						model: request.modelId,
						prompt: request.prompt,
						response_format: 'b64_json',
						...request.options,
					},
					{ signal: request.signal }
				);
			} catch (error) {
				const status = (error as { status?: number }).status ?? 0;
				const message = (error as Error).message ?? String(error);
				if (status === 401 || status === 403) throw new ImageProviderAuthError(message);
				throw error;
			}
			const image = response.data?.[0];
			if (image?.b64_json) {
				return { base64: image.b64_json, mimeType: detectMimeType(image.b64_json) };
			}
			if (image?.url) return fetchImageAsBase64(image.url, request.signal);
			throw new ImageProviderRequestError(phrase('noImage', { name: spec.name }));
		},
	};
}
