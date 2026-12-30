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

const LISTEN_PATH = 'listen';
const LISTEN_V2_PATH = '../v2/listen';
const LISTEN_V2_PROTOCOL = 'listen-v2';
const LISTEN_AUTH_SCHEME = 'Token';
const LINEAR16_ENCODING = 'linear16';

type ListenTranscriptionResponse = {
	metadata?: {
		duration?: number;
	};
	results?: {
		channels?: Array<{
			alternatives?: Array<{
				transcript?: string;
			}>;
		}>;
	};
};

export interface ListenSttAdapterOptions extends SttProviderSpec {
	fetchFactory?: typeof fetch;
}

export function createListenSttAdapter(opts: ListenSttAdapterOptions): SttAdapter {
	if (!opts.apiKey) throw new SttProviderAuthError(phrase('apiKeyMissing', { provider: opts.name }));
	const provider = opts;
	const fetcher = opts.fetchFactory ?? fetch;

	return {
		async transcribe(request: SttAdapterTranscriptionRequest): Promise<SttTranscriptionResult> {
			const file = await createAudioFile(request.audio);
			const body = Buffer.from(await file.arrayBuffer());
			const endpoint = new URL(LISTEN_PATH, `${provider.baseURL}/`);
			endpoint.searchParams.set('model', request.modelId);
			endpoint.searchParams.set('mip_opt_out', 'true');
			if (request.language) endpoint.searchParams.set('language', request.language);
			if (request.prompt)
				endpoint.searchParams.set(
					request.metadata?.inputs.keyterm ? 'keyterm' : 'keywords',
					request.prompt
				);

			const response = await fetcher(endpoint, {
				method: 'POST',
				headers: {
					Authorization: `${LISTEN_AUTH_SCHEME} ${provider.apiKey}`,
					'Content-Type': request.audio.mimeType,
				},
				body,
				signal: request.signal,
			});
			if (response.status === 401 || response.status === 403) {
				throw new SttProviderAuthError(await response.text());
			}
			if (!response.ok) {
				throw new SttProviderRequestError(await response.text());
			}

			const data = (await response.json()) as ListenTranscriptionResponse;
			const text = data.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '';
			const usage = toUsage(data.metadata);

			return {
				text,
				metadata: {
					providerId: provider.id,
					providerName: provider.name,
					modelId: request.modelId,
					...(request.language ? { language: request.language } : {}),
					createdAt: new Date().toISOString(),
					...(usage ? { usage } : {}),
				},
			};
		},

		async startRealtime(
			request: SttAdapterRealtimeStartRequest,
			emit: SttRealtimeEventHandler
		): Promise<SttRealtimeConnection> {
			const socket = privacyWebSocket(listenRealtimeUrl(provider, request), {
				headers: { Authorization: `${LISTEN_AUTH_SCHEME} ${provider.apiKey}` },
			});
			await waitForOpen(socket);
			return createListenRealtimeConnection(socket, request, emit);
		},
	};
}

type ListenRealtimeResponse = {
	type?: string;
	event?: string;
	transcript?: string;
	turn_index?: number;
	description?: string;
	is_final?: boolean;
	speech_final?: boolean;
	channel?: {
		alternatives?: Array<{
			transcript?: string;
		}>;
	};
};

function createListenRealtimeConnection(
	socket: WebSocket,
	request: SttAdapterRealtimeStartRequest,
	emit: SttRealtimeEventHandler
): SttRealtimeConnection {
	let closed = false;
	let completedCount = 0;
	let partial = '';

	const emitDelta = (itemId: string, transcript: string): void => {
		const item = { sessionId: request.sessionId, itemId, contentIndex: 0 };
		const delta = transcript.startsWith(partial) ? transcript.slice(partial.length) : undefined;
		partial = transcript;
		if (delta) emit({ type: 'delta', ...item, delta });
		else if (delta === undefined) emit({ type: 'completed', ...item, transcript });
	};

	const emitCompleted = (itemId: string, transcript: string): void => {
		partial = '';
		emit({ type: 'completed', sessionId: request.sessionId, itemId, contentIndex: 0, transcript });
	};

	const emitError = (message: string): void => {
		if (!closed) emit({ type: 'error', sessionId: request.sessionId, message });
	};

	const emitClosed = (code?: number, reason?: Buffer): void => {
		if (closed) return;
		closed = true;
		emit({ type: 'closed', sessionId: request.sessionId, code, reason });
	};

	const handleMessage = (message: string): void => {
		let data: ListenRealtimeResponse;
		try {
			data = JSON.parse(message) as ListenRealtimeResponse;
		} catch {
			return;
		}
		if (data.type === 'Error') {
			emitError(data.description ?? phrase('sttRealtimeError', { providerName: request.providerName }));
			return;
		}
		if (data.type === 'CloseStream') {
			socket.close(1000, 'completed');
			return;
		}
		if (data.type === 'TurnInfo') {
			const transcript = data.transcript;
			if (!transcript) return;
			const itemId = `${request.sessionId}-${data.turn_index ?? 0}`;
			if (data.event === 'EndOfTurn') emitCompleted(itemId, transcript);
			else emitDelta(itemId, transcript);
			return;
		}
		const transcript = data.channel?.alternatives?.[0]?.transcript;
		if (!transcript) return;

		const itemId = `${request.sessionId}-${completedCount}`;
		if (data.speech_final) {
			emit({
				type: 'committed',
				sessionId: request.sessionId,
				itemId,
			});
		}
		if (data.is_final) {
			completedCount += 1;
			emitCompleted(itemId, transcript);
			return;
		}
		emitDelta(itemId, transcript);
	};

	socket.on('message', (data) => handleMessage(data.toString()));
	socket.once('close', emitClosed);
	socket.once('error', (error) => emitError(error.message));

	return {
		async appendAudio(audio: string): Promise<void> {
			socket.send(Buffer.from(audio, 'base64'));
		},

		async finish(): Promise<void> {
			socket.send(JSON.stringify({ type: 'CloseStream' }));
		},

		async cancel(): Promise<void> {
			socket.close(1000, 'cancelled');
			emitClosed();
		},
	};
}

function listenRealtimeUrl(
	provider: SttProviderSpec,
	request: SttAdapterRealtimeStartRequest
): string {
	const v2 = provider.protocol === LISTEN_V2_PROTOCOL;
	const url = new URL(v2 ? LISTEN_V2_PATH : LISTEN_PATH, `${provider.baseURL}/`);
	url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
	url.searchParams.set('model', request.modelId);
	url.searchParams.set('mip_opt_out', 'true');
	url.searchParams.set('encoding', LINEAR16_ENCODING);
	url.searchParams.set('sample_rate', String(request.sampleRate));
	if (v2) {
		if (request.prompt) url.searchParams.set('keyterm', request.prompt);
		const hint = request.language?.split('-')[0].toLowerCase();
		const hints = request.metadata?.inputs.language_hint?.enum;
		if (hint && hints?.includes(hint)) url.searchParams.set('language_hint', hint);
	} else {
		url.searchParams.set('channels', '1');
		url.searchParams.set('interim_results', 'true');
		url.searchParams.set('smart_format', 'true');
		if (request.language) url.searchParams.set('language', request.language);
	}
	return url.toString();
}

async function waitForOpen(socket: WebSocket): Promise<void> {
	if (socket.readyState === WebSocket.OPEN) return;
	await new Promise<void>((resolve, reject) => {
		socket.once('open', resolve);
		socket.once('error', reject);
		socket.once('unexpected-response', (_request, response) => {
			let body = '';
			response.on('data', (chunk: Buffer) => (body += chunk.toString()));
			response.on('end', () => {
				socket.terminate();
				const error = new SttProviderRequestError(body || `HTTP ${response.statusCode}`);
				reject(response.statusCode === 401 || response.statusCode === 403 ? new SttProviderAuthError(error.message) : error);
			});
		});
	});
}

function toUsage(metadata: ListenTranscriptionResponse['metadata']): SttUsage | undefined {
	if (!metadata || typeof metadata.duration !== 'number') return undefined;
	return { durationSeconds: metadata.duration };
}
