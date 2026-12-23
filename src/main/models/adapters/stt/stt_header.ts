import { createAudioFile } from './stt_audio';
import { SttProviderAuthError, SttProviderRequestError } from './stt_errors';
import type { SttAdapter, SttProviderSpec } from './stt_types';
import { phrase } from '../../../phrase';

export function createHeaderSttAdapter(spec: SttProviderSpec): SttAdapter {
	if (!spec.apiKey) throw new SttProviderAuthError(phrase('apiKeyMissing', { provider: spec.name }));
	return {
		async transcribe(request) {
			const form = new FormData();
			form.set('model', request.modelId);
			form.set('file', await createAudioFile(request.audio));
			form.set('response_format', 'json');
			form.set('stream', 'false');
			const response = await fetch(`${spec.baseURL}/speech_to_text`, {
				method: 'POST',
				body: form,
				signal: request.signal,
				headers: {
					Authorization: `Bearer ${spec.apiKey}`,
					...(request.language ? { language: request.language } : {}),
				},
			});
			if (response.status === 401 || response.status === 403)
				throw new SttProviderAuthError(phrase('authFailed', { name: spec.name }));
			if (!response.ok)
				throw new SttProviderRequestError(
					phrase('providerRequestFailed', { name: spec.name, status: response.status, value: await response.text() })
				);
			const data = (await response.json()) as { text?: string; duration?: number };
			if (typeof data.text !== 'string')
				throw new SttProviderRequestError(phrase('sttNoTranscription', { name: spec.name }));
			return {
				text: data.text,
				metadata: {
					providerId: spec.id,
					providerName: spec.name,
					modelId: request.modelId,
					createdAt: new Date().toISOString(),
					...(typeof data.duration === 'number'
						? { usage: { durationSeconds: data.duration } }
						: {}),
				},
			};
		},
	};
}
