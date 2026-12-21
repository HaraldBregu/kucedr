import { ImageProviderAuthError, ImageProviderRequestError } from './tti_errors';
import { fetchImageAsBase64, poll, requestJson, IMAGE_POLL_ATTEMPTS, IMAGE_POLL_INTERVAL_MS } from './tti_shared';
import type { ImageAdapter, ImageProviderSpec } from './tti_types';

type Generation = {
	id?: string;
	state?: string;
	failure_reason?: string;
	assets?: { image?: string };
};

export function createGenerationsImageAdapter(spec: ImageProviderSpec): ImageAdapter {
	if (!spec.apiKey) throw new ImageProviderAuthError(`${spec.name} API key not configured.`);
	const baseURL = spec.baseURL;
	const headers = { Authorization: `Bearer ${spec.apiKey}`, 'Content-Type': 'application/json' };

	return {
		async generate(request) {
			const submitted = await requestJson<Generation>(
				spec.name,
				`${baseURL}/generations/image`,
				{
					method: 'POST',
					headers,
					body: JSON.stringify({ prompt: request.prompt, model: request.modelId, ...request.options }),
					signal: request.signal,
				}
			);
			if (!submitted.id) {
				throw new ImageProviderRequestError(`${spec.name}: generation was not accepted.`);
			}

			const imageUrl = await poll(spec.name, IMAGE_POLL_ATTEMPTS, IMAGE_POLL_INTERVAL_MS, async () => {
				const generation = await requestJson<Generation>(
					spec.name,
					`${baseURL}/generations/${submitted.id}`,
					{ headers, signal: request.signal }
				);
				if (generation.state === 'completed') {
					if (!generation.assets?.image) {
						throw new ImageProviderRequestError(`${spec.name}: result contained no image.`);
					}
					return generation.assets.image;
				}
				if (generation.state === 'failed') {
					throw new ImageProviderRequestError(
						`${spec.name}: generation failed. ${generation.failure_reason ?? ''}`.trim()
					);
				}
				return undefined;
			});
			return fetchImageAsBase64(imageUrl, request.signal);
		},
	};
}
