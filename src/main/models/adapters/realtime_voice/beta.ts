import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import type WebSocket from 'ws';
import { privacyWebSocket } from '../../../privacy/websocket';
import { realtimeVoiceSocketUrl } from './endpoint';
import { CompatibleRealtimeVoiceAdapter } from './realtime_voice_compatible';
import { createPcmResampler } from './resample';
import type {
	RealtimeVoiceAdapter,
	RealtimeVoiceModelSpec,
	RealtimeVoiceProviderSpec,
	RealtimeVoiceServerEvent,
	RealtimeVoiceSocket,
} from './realtime_voice_types';
import { REALTIME_VOICE_SAMPLE_RATE } from '../../../../shared/realtime_voice';
import { phrase } from '../../../phrase';

export function createBetaRealtimeVoiceAdapter(
	provider: RealtimeVoiceProviderSpec,
	model: RealtimeVoiceModelSpec,
	socketFactory: (url: string, options: WebSocket.ClientOptions) => WebSocket = (url, options) =>
		privacyWebSocket(url, options)
): RealtimeVoiceAdapter {
	return {
		async connect(request, emit, signal) {
			signal?.throwIfAborted();
			if (!provider.apiKey) throw new Error(phrase('apiKeyMissing', { provider: provider.name }));
			const url = realtimeVoiceSocketUrl(model, request.options, provider.name);
			url.searchParams.set('model', request.modelId);
			const instructions = [
				request.instructions,
				...request.history.map(
					(message) => `Conversation history (${message.role}): ${message.text}`
				),
			].join('\n\n');
			const session: Record<string, unknown> = {
				instructions,
				modalities: ['text', 'audio'],
				turn_detection: { type: 'server_vad', threshold: 0.5, silence_duration_ms: 800 },
				audio: {
					input: {
						format: {
							type: 'pcm',
							sample_rate: 16000,
							sample_format: 's16le',
							channels: 1,
							packing: 'interleaved',
							channel_layout: 'mono',
						},
					},
					output: {
						voice: request.voice.trim(),
						format: { type: 'pcm', sample_rate: REALTIME_VOICE_SAMPLE_RATE },
					},
				},
				tools: request.tools.map((tool) => ({
					type: 'function',
					function: { name: tool.id, description: tool.description, parameters: tool.schema },
				})),
			};
			for (const key of [
				'temperature',
				'max_tokens',
				'top_p',
				'seed',
				'presence_penalty',
				'repetition_penalty',
			]) {
				const value = request.options?.[key];
				if (typeof value === 'number') session[key] = value;
			}
			const compatible = new CompatibleRealtimeVoiceAdapter({
				provider,
				model,
				serverInterrupts: false,
				session: () => session,
				socketFactory: () => {
					const socket = socketFactory(url.toString(), {
						headers: { Authorization: `Bearer ${provider.apiKey}` },
					});
					const events = new EventEmitter();
					const resample = createPcmResampler();
					const send = (event: object): void =>
						socket.send(JSON.stringify({ event_id: randomUUID(), ...event }));
					socket.on('message', (message) => {
						let data: Record<string, unknown>;
						try {
							data = JSON.parse(message.toString());
						} catch {
							return;
						}
						if (typeof data.type !== 'string') return;
						if (data.type.startsWith('response.audio'))
							data.type = data.type.replace('response.audio', 'response.output_audio');
						events.emit('event', data as unknown as RealtimeVoiceServerEvent);
					});
					socket.on('error', (error) => events.emit('error', error));
					return {
						socket,
						on: (event, listener) => events.on(event, listener),
						send(event) {
							if (event.type === 'input_audio_buffer.append') {
								const audio = resample(Buffer.from(event.audio, 'base64'));
								if (audio.length) send({ ...event, audio: audio.toString('base64') });
								return;
							}
							send(event);
						},
						close: (props) => socket.close(props?.code ?? 1000, props?.reason),
					} satisfies RealtimeVoiceSocket;
				},
			});
			return compatible.connect({ ...request, history: [] }, emit, signal);
		},
	};
}
