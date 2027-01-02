import { generateJobMedia } from '../jobs/generation';
import { inputDefault } from './defaults';
import { speechResult } from './tts_audio';
import { SpeechProviderAuthError, SpeechProviderRequestError } from './tts_errors';
import type { SpeechAdapter, SpeechProviderSpec } from './tts_types';
import { phrase } from '../../../phrase';

export function createJobsSpeechAdapter(spec: SpeechProviderSpec): SpeechAdapter {
	if (!spec.apiKey) throw new SpeechProviderAuthError(phrase('apiKeyMissing', { provider: spec.name }));
	return {
		async synthesize(request) {
			const endpoint = request.metadata?.endpoint;
			if (!endpoint)
				throw new SpeechProviderRequestError(phrase('noEndpoint', { name: spec.name }));
			const media = await generateJobMedia(
				spec,
				endpoint.replaceAll('{model}', request.metadata?.apiModelId ?? request.modelId),
				{
					...request.options,
					script: request.text,
					voice_preset:
						request.voice ??
						request.options?.voice_preset ??
						inputDefault(request.metadata, ['voice_preset']),
				},
				{ auth: SpeechProviderAuthError, request: SpeechProviderRequestError }
			);
			return speechResult(media.base64, media.mimeType, spec, request);
		},
	};
}
