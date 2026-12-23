import { BYTES_FLAT_PROTOCOL, createBytesSpeechAdapter } from './tts_bytes';
import { createContentSpeechAdapter } from './tts_content';
import { createJobsSpeechAdapter } from './tts_jobs';
import { createPlainSpeechAdapter } from './tts_plain';
import { createSpeakSpeechAdapter } from './tts_speak';
import { createAudioSpeechAdapter } from './tts_speech';
import { createSynthesizerSpeechAdapter } from './tts_synthesizer';
import { createT2aSpeechAdapter } from './tts_t2a';
import { createVoiceSpeechAdapter } from './tts_voice';
import { SpeechProviderUnsupportedError } from './tts_errors';
import type { SpeechAdapter, SpeechProviderSpec } from './tts_types';
import { phrase } from '../../../phrase';

const TTS_PROTOCOLS: Readonly<Record<string, (spec: SpeechProviderSpec) => SpeechAdapter>> = {
	'audio-speech': createAudioSpeechAdapter,
	'text-to-speech': createVoiceSpeechAdapter,
	'text-to-dialogue': createVoiceSpeechAdapter,
	'text-to-dialogue-stream': createVoiceSpeechAdapter,
	tts: createPlainSpeechAdapter,
	'tts-bytes': createBytesSpeechAdapter,
	[BYTES_FLAT_PROTOCOL]: createBytesSpeechAdapter,
	speak: createSpeakSpeechAdapter,
	'generate-content': createContentSpeechAdapter,
	'generate-content-voice': createContentSpeechAdapter,
	t2a: createT2aSpeechAdapter,
	jobs: createJobsSpeechAdapter,
	'speech-synthesizer': createSynthesizerSpeechAdapter,
};

export function buildSpeechAdapter(provider: SpeechProviderSpec, modelName: string): SpeechAdapter {
	const create =
		provider.protocol && Object.hasOwn(TTS_PROTOCOLS, provider.protocol)
			? TTS_PROTOCOLS[provider.protocol]
			: undefined;
	if (!create) {
		throw new SpeechProviderUnsupportedError(
			phrase('noProtocolNamed', { name: modelName, name2: provider.name })
		);
	}
	return create(provider);
}
