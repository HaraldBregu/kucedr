import { VideoProviderAuthError, VideoProviderRequestError } from './ttv_errors';
import { fetchVideoAsBase64, poll, requestJson, VIDEO_POLL_ATTEMPTS, VIDEO_POLL_INTERVAL_MS } from './ttv_shared';
import type { VideoAdapter, VideoProviderSpec } from './ttv_types';

type Generation = {
	id?: string;
	state?: string;
	failure_reason?: string;
	assets?: { video?: string };
};

export function createGenerationsVideoAdapter(spec: VideoProviderSpec): VideoAdapter {
	if (!spec.apiKey) throw new VideoProviderAuthError(`${spec.name} API key not configured.`);
	const baseURL = spec.baseURL;
	const headers = { Authorization: `Bearer ${spec.apiKey}`, 'Content-Type': 'application/json' };

	return {
		async generate(request) {
			const submitted = await requestJson<Generation>(spec.name, `${baseURL}/generations`, {
				method: 'POST',
				headers,
				body: JSON.stringify({ prompt: request.prompt, model: request.modelId, ...request.options }),
				signal: request.signal,
			});
			if (!submitted.id) {
				throw new VideoProviderRequestError(`${spec.name}: generation was not accepted.`);
			}

			const videoUrl = await poll(spec.name, VIDEO_POLL_ATTEMPTS, VIDEO_POLL_INTERVAL_MS, request.signal, async () => {
				const generation = await requestJson<Generation>(
					spec.name,
					`${baseURL}/generations/${submitted.id}`,
					{ headers, signal: request.signal }
				);
				if (generation.state === 'completed') {
					if (!generation.assets?.video) {
						throw new VideoProviderRequestError(`${spec.name}: result contained no video.`);
					}
					return generation.assets.video;
				}
				if (generation.state === 'failed') {
					throw new VideoProviderRequestError(
						`${spec.name}: generation failed. ${generation.failure_reason ?? ''}`.trim()
					);
				}
				return undefined;
			});
			return fetchVideoAsBase64(videoUrl, request.signal);
		},
	};
}
