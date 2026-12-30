import type { IpcModule } from './core/module';
import { streamText } from '../models/text/stream';
import { ModelRenderer } from './core/model';
import { TrustedRenderer } from './core/trusted';
import type { EventBus } from '../event_bus';
import type { AppRegistry } from '../apps/app_registry';
import type { WindowContextManager } from '../window_context';
import {
	EmbeddingChannels,
	ImageChannels,
	SoundChannels,
	SpeechChannels,
	RealtimeVoiceChannels,
	SttChannels,
	TextChannels,
	VideoChannels,
} from '../../shared/ipc_channels_definitions';
import { embedding, image, sound, text, video, voice } from '../models/index';
import { session } from '../mask/session';
import { spoken } from '../mask/spoken';
import { saveMedia } from '../shared/media';
import { SPEECH_MAX_TEXT_LENGTH } from '../../shared/speech_types';
import {
	getModelId,
	getOptions,
	getProviderId,
	setModelId,
	setOptions,
	setProviderId,
} from '../models/selection';
import {
	appendRealtimeAudio,
	cancelRealtime,
	finishRealtime,
	getSelection,
	listModels,
	listProviders,
	saveSelection,
	startRealtime,
	transcribe as sttTranscribe,
} from '../models/adapters/stt';
import { getRealtimeVoiceSetup, setRealtimeVoiceSetup } from '../models/realtime';

const hidden = <T extends { prompt: string }>(request: T): T =>
	typeof request?.prompt === 'string' ? { ...request, prompt: session().hide(request.prompt) } : request;

export interface ModelsIpcDependencies {
	windows: WindowContextManager;
	apps: AppRegistry;
}

export class ModelsIpc implements IpcModule<ModelsIpcDependencies> {
	readonly name = 'models';

	register({ windows, apps }: ModelsIpcDependencies, _eventBus: EventBus): void {
		const trusted = new ModelRenderer(windows, apps);
		const settings = new TrustedRenderer(windows, apps);
		trusted.command(EmbeddingChannels.createEmbedding, (request) =>
			embedding.createEmbedding(request)
		);
		trusted.query(EmbeddingChannels.getProviderId, () => getProviderId('embedding'));
		settings.command(EmbeddingChannels.setProviderId, (providerId) =>
			setProviderId('embedding', providerId)
		);
		trusted.query(EmbeddingChannels.getModelId, () => getModelId('embedding'));
		settings.command(EmbeddingChannels.setModelId, (modelId) => setModelId('embedding', modelId));

		trusted.command(ImageChannels.createImage, async (request) => {
			const result = await image.createImage(hidden(request));
			const extension = result.mimeType.split('/')[1]?.split('+')[0] || 'png';
			return { ...result, path: await saveMedia('image', extension, result.base64) };
		});
		trusted.query(ImageChannels.getProviderId, () => getProviderId('image'));
		settings.command(ImageChannels.setProviderId, (providerId) =>
			setProviderId('image', providerId)
		);
		trusted.query(ImageChannels.getModelId, () => getModelId('image'));
		settings.command(ImageChannels.setModelId, (modelId) => setModelId('image', modelId));
		trusted.query(ImageChannels.getOptions, () => getOptions('image'));
		settings.command(ImageChannels.setOptions, (options) => {
			setOptions('image', options);
			return getOptions('image');
		});

		trusted.command(SoundChannels.createSound, async (request) => {
			const result = await sound.createSound(hidden(request));
			await sound.saveSoundFile(result);
			return result;
		});
		trusted.query(SoundChannels.listSounds, () => sound.listSounds());
		trusted.query(SoundChannels.getProviderId, () => getProviderId('sound'));
		settings.command(SoundChannels.setProviderId, (providerId) =>
			setProviderId('sound', providerId)
		);
		trusted.query(SoundChannels.getModelId, () => getModelId('sound'));
		settings.command(SoundChannels.setModelId, (modelId) => setModelId('sound', modelId));
		trusted.query(SoundChannels.getOptions, () => getOptions('sound'));
		settings.command(SoundChannels.setOptions, (options) => {
			setOptions('sound', options);
			return getOptions('sound');
		});

		const textStreams = new Map<string, AbortController>();
		trusted.commandWithEvent(TextChannels.streamText, async (event, id, request) => {
			if (typeof id !== 'string' || !id.trim()) throw new Error('Invalid stream id.');
			const key = `${event.sender.id}:${id}`;
			if (textStreams.has(key)) throw new Error('Stream already exists.');
			const controller = new AbortController();
			textStreams.set(key, controller);
			try {
				return await streamText(request, controller.signal, (delta) => { if (!event.sender.isDestroyed() && !controller.signal.aborted) event.sender.send(TextChannels.delta, { id, delta }); });
			} finally { textStreams.delete(key); }
		});
		trusted.commandWithEvent(TextChannels.cancelStream, (event, id) => { textStreams.get(`${event.sender.id}:${id}`)?.abort(); });
		trusted.command(TextChannels.generateText, (request) => text.generateText(request));
		trusted.query(TextChannels.getProviderId, () => getProviderId('text'));
		settings.command(TextChannels.setProviderId, (providerId) => setProviderId('text', providerId));
		trusted.query(TextChannels.getModelId, () => getModelId('text'));
		settings.command(TextChannels.setModelId, (modelId) => setModelId('text', modelId));

		trusted.command(VideoChannels.createVideo, async (request) => {
			const result = await video.createVideo(hidden(request));
			const path = await video.saveVideoFile(result);
			return { ...result, path };
		});
		trusted.query(VideoChannels.getProviderId, () => getProviderId('video'));
		settings.command(VideoChannels.setProviderId, (providerId) =>
			setProviderId('video', providerId)
		);
		trusted.query(VideoChannels.getModelId, () => getModelId('video'));
		settings.command(VideoChannels.setModelId, (modelId) => setModelId('video', modelId));
		trusted.query(VideoChannels.getOptions, () => getOptions('video'));
		settings.command(VideoChannels.setOptions, (options) => {
			setOptions('video', options);
			return getOptions('video');
		});

		trusted.command(SpeechChannels.synthesize, (request) =>
			voice.synthesize({ ...request, text: spoken(request?.text).slice(0, SPEECH_MAX_TEXT_LENGTH) })
		);
		trusted.command(SpeechChannels.createVoice, async (request) => {
			const result = await voice.synthesize({ ...request, text: spoken(request?.text, true) });
			const extension = result.mimeType === 'audio/mpeg' ? 'mp3' : result.mimeType.split('/')[1]?.split('+')[0] || 'mp3';
			return { ...result, path: await saveMedia('voice', extension, result.audio) };
		});
		trusted.query(SpeechChannels.getProviderId, () => getProviderId('voice'));
		trusted.query(SpeechChannels.getOptions, () => getOptions('voice'));
		settings.command(SpeechChannels.setOptions, (options) => {
			setOptions('voice', options);
			return getOptions('voice');
		});
		settings.command(SpeechChannels.setProviderId, (providerId) =>
			setProviderId('voice', providerId)
		);
		trusted.query(SpeechChannels.getModelId, () => getModelId('voice'));
		settings.command(SpeechChannels.setModelId, (modelId) => setModelId('voice', modelId));

		trusted.query(RealtimeVoiceChannels.getProviderId, () => getProviderId('realtimeVoice'));
		trusted.query(RealtimeVoiceChannels.getSetup, () => getRealtimeVoiceSetup());
		settings.command(RealtimeVoiceChannels.setSetup, (request) => setRealtimeVoiceSetup(request));
		settings.command(RealtimeVoiceChannels.setProviderId, (providerId) => {
			if (typeof providerId !== 'string' || !providerId.trim()) {
				throw new Error('Invalid realtime voice provider id.');
			}
			setProviderId('realtimeVoice', providerId.trim());
		});
		trusted.query(RealtimeVoiceChannels.getModelId, () => getModelId('realtimeVoice'));
		settings.command(RealtimeVoiceChannels.setModelId, (modelId) => {
			if (typeof modelId !== 'string' || !modelId.trim()) {
				throw new Error('Invalid realtime voice model id.');
			}
			setModelId('realtimeVoice', modelId.trim());
		});
		trusted.query(RealtimeVoiceChannels.getOptions, () => getOptions('realtimeVoice'));
		settings.command(RealtimeVoiceChannels.setOptions, (options) => {
			if (!options || typeof options !== 'object' || Array.isArray(options)) {
				throw new Error('Invalid realtime voice options.');
			}
			setOptions('realtimeVoice', { ...options });
			return getOptions('realtimeVoice');
		});

		trusted.query(SttChannels.getSelection, (mode) => getSelection(mode));
		trusted.query(SttChannels.listProviders, () => listProviders());
		trusted.query(SttChannels.listModels, (providerId) => listModels(providerId));
		settings.command(SttChannels.saveSelection, (providerId, modelId, mode) =>
			saveSelection(providerId, modelId, mode)
		);
		trusted.query(SttChannels.getProviderId, () => getProviderId('transcribe'));
		settings.command(SttChannels.setProviderId, (providerId) =>
			setProviderId('transcribe', providerId)
		);
		trusted.query(SttChannels.getModelId, () => getModelId('transcribe'));
		settings.command(SttChannels.setModelId, (modelId) => setModelId('transcribe', modelId));
		trusted.command(SttChannels.transcribe, (request) => sttTranscribe(request));
		trusted.commandWithEvent(SttChannels.startRealtime, async (event, request) => {
			const window = event.sender;
			// A closed window ends its dictation, so no socket outlives it.
			let id = '';
			const stop = (): void => void cancelRealtime(id).catch(() => undefined);
			const session = await startRealtime(request, (sttEvent) => {
				if (sttEvent.type === 'closed') window.off('destroyed', stop);
				if (!window.isDestroyed()) window.send(SttChannels.realtimeEvent, sttEvent);
			});
			id = session.id;
			if (window.isDestroyed()) stop();
			else window.once('destroyed', stop);
			return session;
		});
		trusted.command(SttChannels.appendRealtimeAudio, (sessionId, audio) =>
			appendRealtimeAudio(sessionId, audio)
		);
		trusted.command(SttChannels.finishRealtime, (sessionId) => finishRealtime(sessionId));
		trusted.command(SttChannels.cancelRealtime, (sessionId) => cancelRealtime(sessionId));
	}
}
