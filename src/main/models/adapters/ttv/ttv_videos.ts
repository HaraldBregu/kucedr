import { VideoProviderAuthError, VideoProviderRequestError } from './ttv_errors';
import { fetchVideoAsBase64, poll, requestJson, VIDEO_POLL_ATTEMPTS, VIDEO_POLL_INTERVAL_MS } from './ttv_shared';
import type { VideoAdapter, VideoProviderSpec } from './ttv_types';

type VideosResponse = {
	request_id?: string;
	status?: string;
	error?: string;
	video?: { url?: string };
};

export function createVideosAdapter(spec: VideoProviderSpec): VideoAdapter {
	if (!spec.apiKey) throw new VideoProviderAuthError(`${spec.name} API key not configured.`);
	const baseURL = spec.baseURL;
	const headers = { Authorization: `Bearer ${spec.apiKey}`, 'Content-Type': 'application/json' };

	return {
		async generate(request) {
			const submitted = await requestJson<VideosResponse>(
				spec.name,
				`${baseURL}/videos/generations`,
				{
					method: 'POST',
					headers,
					body: JSON.stringify({ model: request.modelId, prompt: request.prompt, ...request.options }),
					signal: request.signal,
				}
			);
			if (!submitted.request_id) {
				throw new VideoProviderRequestError(`${spec.name}: generation was not accepted.`);
			}

			const videoUrl = await poll(spec.name, VIDEO_POLL_ATTEMPTS, VIDEO_POLL_INTERVAL_MS, request.signal, async () => {
				const status = await requestJson<VideosResponse>(
					spec.name,
					`${baseURL}/videos/${submitted.request_id}`,
					{ headers, signal: request.signal }
				);
				if (status.status === 'done') {
					if (!status.video?.url) {
						throw new VideoProviderRequestError(`${spec.name}: result contained no video.`);
					}
					return status.video.url;
				}
				if (status.status === 'failed' || status.status === 'expired') {
					throw new VideoProviderRequestError(
						`${spec.name}: generation ${status.status}. ${status.error ?? ''}`.trim()
					);
				}
				return undefined;
			});
			return fetchVideoAsBase64(videoUrl, request.signal);
		},
	};
}
