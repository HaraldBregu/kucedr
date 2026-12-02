import { InferenceClient } from '@huggingface/inference';
import { blobToBase64 } from '../huggingface/base64';
import { splitOptions } from '../huggingface/split';
import { isUnauthorized } from '../huggingface/unauthorized';
import { VideoProviderAuthError } from './ttv_errors';
import type { VideoAdapter, VideoProviderSpec } from './ttv_types';

export function createHuggingFaceVideoAdapter(spec: VideoProviderSpec): VideoAdapter {
	if (!spec.apiKey) throw new VideoProviderAuthError(`${spec.name} API key not configured.`);
	const client = new InferenceClient(spec.apiKey);

	return {
		async generate(request) {
			const { provider, parameters } = splitOptions(request.options);
			try {
				const blob = await client.textToVideo(
					{ model: request.modelId, provider: provider as 'auto', inputs: request.prompt, parameters },
					{ signal: request.signal }
				);
				return blobToBase64(blob, 'video/mp4');
			} catch (error) {
				if (isUnauthorized(error)) throw new VideoProviderAuthError((error as Error).message);
				throw error;
			}
		},
	};
}
