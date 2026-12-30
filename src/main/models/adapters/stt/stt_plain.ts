import WebSocket from 'ws';
import { privacyWebSocket } from '../../../privacy/websocket';
import { createAudioFile } from './stt_audio';
import { SttProviderAuthError, SttProviderRequestError } from './stt_errors';
import type {
	SttAdapter,
	SttAdapterRealtimeStartRequest,
	SttAdapterTranscriptionRequest,
	SttProviderSpec,
	SttRealtimeConnection,
	SttRealtimeEventHandler,
} from './stt_types';
import type { SttTranscriptionResult, SttUsage } from '../../../../shared/stt_transcription';
import { phrase } from '../../../phrase';

const PLAIN_STT_PATH = 'stt';
const PLAIN_STT_AUTH_SCHEME = 'Bearer';
const PLAIN_REALTIME_AUDIO_DONE = 'audio.done';

type PlainTranscriptionResponse = {
	text?: string;
	language?: string;
	duration?: number;
	segments?: Array<{ text?: string }>;
};

type PlainRealtimeResponse = {
	type?: string;
	text?: string;
	is_final?: boolean;
	speech_final?: boolean;
	message?: string;
};

export interface PlainSttAdapterOptions extends SttProviderSpec {
	fetchFactory?: typeof fetch;
}

export function createPlainSttAdapter(opts: PlainSttAdapterOptions): SttAdapter {
	if (!opts.apiKey) throw new SttProviderAuthError(phrase('apiKeyMissing', { provider: opts.name }));
	const provider = opts;
	const fetcher = opts.fetchFactory ?? fetch;

	return {
		async transcribe(request: SttAdapterTranscriptionRequest): Promise<SttTranscriptionResult> {
			const file = await createAudioFile(request.audio);
			const form = new FormData();
			if (request.language) form.append('language', request.language);
			if (request.prompt) form.append('prompt', request.prompt);
			form.append('file', file);

			const response = await fetcher(plainSttUrl(provider.baseURL), {
				method: 'POST',
				headers: {
					Authorization: `${PLAIN_STT_AUTH_SCHEME} ${provider.apiKey}`,
				},
				body: form,
				signal: request.signal,
			});
			if (response.status === 401 || response.status === 403) {
				throw new SttProviderAuthError(await response.text());
			}
			if (!response.ok) {
				throw new SttProviderRequestError(await response.text());
			}

			const data = (await response.json()) as PlainTranscriptionResponse;
			const text = data.text ?? data.segments?.map((segment) => segment.text ?? '').join('') ?? '';
			const usage = toUsage(data);

			return {
				text,
				metadata: {
					providerId: provider.id,
					providerName: provider.name,
					modelId: request.modelId,
					...(data.language || request.language
						? { language: data.language ?? request.language }
						: {}),
					createdAt: new Date().toISOString(),
					...(usage ? { usage } : {}),
				},
			};
		},

		async startRealtime(
			request: SttAdapterRealtimeStartRequest,
			emit: SttRealtimeEventHandler
		): Promise<SttRealtimeConnection> {
			const socket = privacyWebSocket(plainRealtimeUrl(provider.baseURL, request), {
				headers: {
					Authorization: `${PLAIN_STT_AUTH_SCHEME} ${provider.apiKey}`,
				},
			});
			await waitForOpen(socket);
			return createPlainRealtimeConnection(socket, request, emit);
		},
	};
}

function createPlainRealtimeConnection(
	socket: WebSocket,
	request: SttAdapterRealtimeStartRequest,
	emit: SttRealtimeEventHandler
): SttRealtimeConnection {
	let closed = false;
	let finished = '';
	let locked = '';
	let transcript = '';

	const emitError = (message: string): void => {
		if (!closed) emit({ type: 'error', sessionId: request.sessionId, message });
	};

	const emitClosed = (code?: number, reason?: Buffer): void => {
		if (closed) return;
		closed = true;
		emit({ type: 'closed', sessionId: request.sessionId, code, reason });
	};

	const handleMessage = (message: string): void => {
		let data: PlainRealtimeResponse;
		try {
			data = JSON.parse(message) as PlainRealtimeResponse;
		} catch {
			return;
		}

		if (data.type === 'transcript.partial') {
			const text = data.text?.trim() ?? '';
			if (data.speech_final) {
				finished = join(finished, text || locked);
				locked = '';
			} else if (data.is_final) locked = join(locked, text);
			transcript =
				data.is_final || data.speech_final ? join(finished, locked) : join(finished, locked, text);
			emit({
				type: 'completed',
				sessionId: request.sessionId,
				itemId: request.sessionId,
				contentIndex: 0,
				transcript,
			});
			return;
		}
		if (data.type === 'transcript.done') {
			emit({
				type: 'completed',
				sessionId: request.sessionId,
				itemId: request.sessionId,
				contentIndex: 0,
				transcript: data.text || transcript,
			});
			socket.close(1000, 'completed');
			return;
		}
		if (data.type === 'error') {
			emitError(data.message ?? phrase('sttRealtimeError', { providerName: request.providerName }));
		}
	};

	socket.on('message', (data, isBinary) => {
		if (!isBinary) handleMessage(data.toString());
	});
	socket.once('close', emitClosed);
	socket.once('error', (error) => emitError(error.message));

	return {
		async appendAudio(audio: string): Promise<void> {
			socket.send(Buffer.from(audio, 'base64'));
		},

		async finish(): Promise<void> {
			socket.send(JSON.stringify({ type: PLAIN_REALTIME_AUDIO_DONE }));
		},

		async cancel(): Promise<void> {
			socket.close(1000, 'cancelled');
			emitClosed();
		},
	};
}

function plainSttUrl(baseURL: string): URL {
	return new URL(PLAIN_STT_PATH, `${baseURL}/`);
}

function plainRealtimeUrl(baseURL: string, request: SttAdapterRealtimeStartRequest): string {
	const url = plainSttUrl(baseURL);
	url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
	url.searchParams.set('encoding', 'pcm');
	url.searchParams.set('sample_rate', String(request.sampleRate));
	url.searchParams.set('interim_results', 'true');
	if (request.language) url.searchParams.set('language', request.language);
	return url.toString();
}

async function waitForOpen(socket: WebSocket): Promise<void> {
	if (socket.readyState === WebSocket.OPEN) return;
	await new Promise<void>((resolve, reject) => {
		socket.once('open', resolve);
		socket.once('error', reject);
	});
}

function join(...parts: string[]): string {
	return parts.filter(Boolean).join(' ');
}

function toUsage(data: PlainTranscriptionResponse): SttUsage | undefined {
	return typeof data.duration === 'number' ? { durationSeconds: data.duration } : undefined;
}
