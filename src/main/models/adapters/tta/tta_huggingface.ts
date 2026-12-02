import { InferenceClient } from '@huggingface/inference';
import { blobToBase64 } from '../huggingface/base64';
import { splitOptions } from '../huggingface/split';
import { isUnauthorized } from '../huggingface/unauthorized';
import { MusicProviderAuthError } from './tta_errors';
import type { MusicAdapter, MusicProviderSpec } from './tta_types';

export function createHuggingFaceMusicAdapter(spec: MusicProviderSpec): MusicAdapter {
	if (!spec.apiKey) throw new MusicProviderAuthError(`${spec.name} API key not configured.`);
	const client = new InferenceClient(spec.apiKey);

	return {
		async generate(request) {
			const { provider, parameters } = splitOptions(request.options);
			try {
				const blob = await client.textToAudio(
					{ model: request.modelId, provider: provider as 'auto', inputs: request.prompt, parameters },
					{ signal: request.signal }
				);
				return blobToBase64(blob, 'audio/wav');
			} catch (error) {
				if (isUnauthorized(error)) throw new MusicProviderAuthError((error as Error).message);
				throw error;
			}
		},
	};
}
