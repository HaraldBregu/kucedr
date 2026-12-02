import { InferenceClient } from '@huggingface/inference';
import { isUnauthorized } from '../huggingface/unauthorized';
import { SttProviderAuthError } from './stt_errors';
import type { SttAdapter, SttProviderSpec } from './stt_types';

export function createHuggingFaceSttAdapter(spec: SttProviderSpec): SttAdapter {
	if (!spec.apiKey) throw new SttProviderAuthError(`${spec.name} API key not configured.`);
	const client = new InferenceClient(spec.apiKey);

	return {
		async transcribe(request) {
			try {
				const output = await client.automaticSpeechRecognition(
					{
						model: request.modelId,
						provider: 'auto',
						inputs: new Blob([Buffer.from(request.audio.data, 'base64')], {
							type: request.audio.mimeType,
						}),
					},
					{ signal: request.signal }
				);
				return {
					text: output.text,
					metadata: {
						providerId: spec.id,
						providerName: spec.name,
						modelId: request.modelId,
						...(request.language ? { language: request.language } : {}),
						createdAt: new Date().toISOString(),
					},
				};
			} catch (error) {
				if (isUnauthorized(error)) throw new SttProviderAuthError((error as Error).message);
				throw error;
			}
		},
	};
}
