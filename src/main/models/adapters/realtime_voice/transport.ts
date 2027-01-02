import type { RealtimeVoiceProviderSpec } from './realtime_voice_types';
import { phrase } from '../../../phrase';

export function realtimeVoiceTransportError(
	error: Error,
	provider: RealtimeVoiceProviderSpec,
	modelId: string
): Error {
	if (/Unexpected server response: 401\b/.test(error.message)) {
		return new Error(
			phrase('voiceKeyRejected', { name: provider.name, modelId }),
			{ cause: error }
		);
	}
	if (/Unexpected server response: 403\b/.test(error.message)) {
		return new Error(
			phrase('voiceDenied', { name: provider.name, modelId }),
			{ cause: error }
		);
	}
	return error;
}
