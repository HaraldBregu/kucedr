import { InferenceClient } from '@huggingface/inference';
import { blobToBase64 } from '../huggingface/base64';
import { splitOptions } from '../huggingface/split';
import { isUnauthorized } from '../huggingface/unauthorized';
import { speechResult } from './tts_audio';
import { SpeechProviderAuthError } from './tts_errors';
import type { SpeechAdapter, SpeechProviderSpec } from './tts_types';

export function createHuggingFaceSpeechAdapter(spec: SpeechProviderSpec): SpeechAdapter {
	if (!spec.apiKey) throw new SpeechProviderAuthError(`${spec.name} API key not configured.`);
	const client = new InferenceClient(spec.apiKey);

	return {
		async synthesize(request) {
			const { provider, parameters } = splitOptions(request.options);
			try {
				const blob = await client.textToSpeech({
					model: request.modelId,
					provider: provider as 'auto',
					inputs: request.text,
					parameters,
				});
				const { base64, mimeType } = await blobToBase64(blob, 'audio/wav');
				return speechResult(base64, mimeType, spec, request);
			} catch (error) {
				if (isUnauthorized(error)) throw new SpeechProviderAuthError((error as Error).message);
				throw error;
			}
		},
	};
}
