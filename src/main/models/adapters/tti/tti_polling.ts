import { ImageProviderAuthError, ImageProviderRequestError } from './tti_errors';
import { fetchImageAsBase64, poll, requestJson, IMAGE_POLL_ATTEMPTS, IMAGE_POLL_INTERVAL_MS } from './tti_shared';
import type { ImageAdapter, ImageProviderSpec } from './tti_types';
import { phrase } from '../../../phrase';

type SubmitResponse = { id?: string; polling_url?: string };
type ResultResponse = { status?: string; result?: { sample?: string } };

export function createPollingImageAdapter(
	spec: ImageProviderSpec,
	references: boolean
): ImageAdapter {
	if (!spec.apiKey) throw new ImageProviderAuthError(phrase('apiKeyMissing', { provider: spec.name }));
	const baseURL = spec.baseURL;
	const headers = { 'x-key': spec.apiKey, 'Content-Type': 'application/json' };

	return {
		async generate(request) {
			const endpoint = request.endpoint ?? request.modelId;
			const submitted = await requestJson<SubmitResponse>(spec.name, `${baseURL}/${endpoint}`, {
				method: 'POST',
				headers,
				body: JSON.stringify({
					prompt: request.prompt,
					...request.options,
					...(request.source
						? references
							? {
									images: [request.source.base64, ...((request.options?.images as string[]) ?? [])],
								}
							: { input_image: request.source.base64 }
						: {}),
				}),
				signal: request.signal,
			});
			const pollingUrl =
				submitted.polling_url ??
				`${baseURL}/get_result?id=${encodeURIComponent(submitted.id ?? '')}`;

			const sample = await poll(spec.name, IMAGE_POLL_ATTEMPTS, IMAGE_POLL_INTERVAL_MS, async () => {
				const result = await requestJson<ResultResponse>(spec.name, pollingUrl, {
					headers: { 'x-key': spec.apiKey },
					signal: request.signal,
				});
				if (result.status === 'Ready') {
					if (!result.result?.sample) {
						throw new ImageProviderRequestError(phrase('resultNoImage', { name: spec.name }));
					}
					return result.result.sample;
				}
				if (['Error', 'Failed', 'Request Moderated', 'Content Moderated'].includes(result.status ?? '')) {
					throw new ImageProviderRequestError(phrase('generationEnded', { name: spec.name, status: result.status }));
				}
				return undefined;
			});
			return fetchImageAsBase64(sample, request.signal);
		},
	};
}
