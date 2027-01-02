import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-stt-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

let mockAddress = '';
const mockModel = (protocol: string, extra: object = {}) => ({
	id: protocol,
	name: protocol,
	type: 'speech-to-text-model',
	apiTypes: ['batch', 'stream'],
	realtime: true,
	authentication: 'api-key',
	url: `${mockAddress}/v1`,
	location: 'remote',
	sampleRate: 16000,
	metadata: { protocol, documentationStatus: 'verified', promptAttachments: [], inputs: {}, ...extra },
});
jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/speech',
			plugin: { id: 'speech', name: 'Speech' },
			manifest: {
				providerId: 'speech',
				providerName: 'Speech',
				models: [
					mockModel('listen'),
					mockModel('listen-v2', { inputs: { language_hint: { type: 'string', enum: ['en', 'it'] } } }),
					mockModel('speech-to-text'),
					mockModel('stt'),
					mockModel('stt-websocket', { inputs: { language: { type: 'string' } } }),
					mockModel('transcriptions'),
					mockModel('transcriptions-intent'),
					mockModel('transcription-session'),
					mockModel('duplex-asr'),
					mockModel('transcriptions-form'),
					mockModel('unknown'),
				],
			},
		},
	],
}));

import {
	appendRealtimeAudio,
	cancelRealtime,
	finishRealtime,
	startRealtime,
	transcribe,
} from '../../../../src/main/models/adapters/stt/stt_transcribe';
import { deleteProvider, setProvider } from '../../../../src/main/settings_store';
import type { SttRealtimeEvent } from '../../../../src/shared/stt_transcription';

type Session = { request: IncomingMessage; url: URL; socket: WebSocket; received: unknown[]; next(): Promise<unknown> };

const key = 'speech-key';
const audio = Buffer.from('some sound').toString('base64');
const fetcher = jest.spyOn(globalThis, 'fetch');
const recording = (modelId: string, extra: object = {}) =>
	transcribe({ providerId: 'speech', modelId, audio: { data: audio, encoding: 'base64', mimeType: 'audio/webm' }, ...extra });
const server = createServer();
const sockets = new WebSocketServer({ noServer: true });
let refuse: { status: number; body: string } | undefined;
let greet: (socket: WebSocket, first: unknown) => void = () => undefined;
let connections: Session[] = [];

server.on('upgrade', (request, socket, head) => {
	if (refuse) {
		socket.end(`HTTP/1.1 ${refuse.status} Refused\r\nContent-Length: ${refuse.body.length}\r\nConnection: close\r\n\r\n${refuse.body}`);
		return;
	}
	sockets.handleUpgrade(request, socket, head, (client) => {
		const received: unknown[] = [];
		const waiting: Array<(message: unknown) => void> = [];
		let read = 0;
		client.on('message', (raw: Buffer, binary) => {
			const text = raw.toString();
			const message = binary ? raw : text.startsWith('{') ? JSON.parse(text) : text;
			received.push(message);
			if (received.length === 1) greet(client, message);
			if (waiting.length) {
				read += 1;
				waiting.shift()?.(message);
			}
		});
		connections.push({
			request,
			url: new URL(request.url ?? '', 'ws://host'),
			socket: client,
			received,
			next: () =>
				read < received.length
					? Promise.resolve(received[read++])
					: new Promise((resolve) => waiting.push(resolve)),
		});
	});
});

const open = async (modelId: string, extra: object = {}) => {
	const events: SttRealtimeEvent[] = [];
	const waiting: Array<{ done(): boolean; resolve(): void }> = [];
	const until = (done: () => boolean): Promise<void> =>
		done() ? Promise.resolve() : new Promise((resolve) => waiting.push({ done, resolve }));
	const end = until(() => events.some((event) => event.type === 'closed'));
	const session = await startRealtime({ providerId: 'speech', modelId, ...extra }, (event) => {
		events.push(event);
		waiting.forEach((entry) => entry.done() && entry.resolve());
	});
	return { session, events, end, until, connection: connections[0] };
};
const shown = (events: SttRealtimeEvent[]): string => {
	const items = new Map<string, string>();
	for (const event of events) {
		if (event.type === 'delta') items.set(event.itemId, (items.get(event.itemId) ?? '') + event.delta);
		if (event.type === 'completed') items.set(event.itemId, event.transcript);
	}
	return [...items.values()].join(' | ');
};
const say = (connection: Session, ...messages: unknown[]): void => {
	for (const message of messages) connection.socket.send(typeof message === 'string' ? message : JSON.stringify(message));
};

beforeAll(async () => {
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	mockAddress = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
beforeEach(() => {
	fetcher.mockReset();
	refuse = undefined;
	greet = () => undefined;
	connections = [];
	setProvider({ id: 'speech', name: 'Speech', apiKey: key, baseUrl: `${mockAddress}/v1` });
});
afterEach(() => connections.forEach(({ socket }) => socket.terminate()));
afterAll(async () => {
	fetcher.mockRestore();
	sockets.close();
	server.closeAllConnections();
	await new Promise((resolve) => server.close(resolve));
	rmSync(data, { recursive: true, force: true });
});

describe('dictation', () => {
	it('keeps Deepgram from training on the voice, live and on a file', async () => {
		const { connection, session, end } = await open('listen', { language: 'it' });
		expect(connection.url.pathname).toBe('/v1/listen');
		expect(Object.fromEntries(connection.url.searchParams)).toEqual({
			model: 'listen',
			mip_opt_out: 'true',
			encoding: 'linear16',
			sample_rate: '16000',
			channels: '1',
			interim_results: 'true',
			smart_format: 'true',
			language: 'it',
		});
		expect(connection.request.headers.authorization).toBe(`Token ${key}`);
		await cancelRealtime(session.id);
		await end;

		connections = [];
		const second = await open('listen-v2', { language: 'it-IT', prompt: 'Kucedr' });
		expect(second.connection.url.pathname).toBe('/v2/listen');
		expect(Object.fromEntries(second.connection.url.searchParams)).toEqual({
			model: 'listen-v2',
			mip_opt_out: 'true',
			encoding: 'linear16',
			sample_rate: '16000',
			keyterm: 'Kucedr',
			language_hint: 'it',
		});
		await cancelRealtime(second.session.id);

		fetcher.mockResolvedValue(
			Response.json({ metadata: { duration: 2.5 }, results: { channels: [{ alternatives: [{ transcript: 'Ciao' }] }] } })
		);
		const result = await recording('listen');
		const [url, init] = fetcher.mock.calls[0];
		expect(new URL(String(url)).searchParams.get('mip_opt_out')).toBe('true');
		expect(Buffer.from(init?.body as Buffer).toString()).toBe('some sound');
		expect(result).toMatchObject({ text: 'Ciao', metadata: { usage: { durationSeconds: 2.5 } } });
	});

	it('shows what Deepgram hears, sentence by sentence', async () => {
		const { connection, session, events, end } = await open('listen');
		const heard = (transcript: string, extra: object = {}) => ({ type: 'Results', channel: { alternatives: [{ transcript }] }, ...extra });

		await appendRealtimeAudio(session.id, audio);
		expect(await connection.next()).toEqual(Buffer.from('some sound'));
		await finishRealtime(session.id);
		expect(await connection.next()).toEqual({ type: 'CloseStream' });
		say(connection, 'not json', heard('Good'), heard('Good mor'), heard('Good morning'), heard('Good evening'));
		say(connection, heard(''), heard('Good evening.', { is_final: true, speech_final: true }), heard('How are'), heard('How are you?', { is_final: true }));
		say(connection, { type: 'CloseStream' });
		await end;

		expect(shown(events)).toBe('Good evening. | How are you?');
		expect(events.flatMap((event) => (event.type === 'delta' ? event.delta : []))).toEqual(['Good', ' mor', 'ning', 'How are']);
		expect(events.filter((event) => event.type === 'closed')).toHaveLength(1);
		await expect(appendRealtimeAudio(session.id, audio)).rejects.toThrow('Unknown');
	});

	it('shows the turns of the newer Deepgram models', async () => {
		const { connection, events, end } = await open('listen-v2');

		say(connection, { type: 'TurnInfo', event: 'StartOfTurn', turn_index: 0, transcript: '' });
		say(connection, { type: 'TurnInfo', event: 'Update', turn_index: 0, transcript: 'Hello' });
		say(connection, { type: 'TurnInfo', event: 'EndOfTurn', turn_index: 0, transcript: 'Hello there.' });
		say(connection, { type: 'TurnInfo', event: 'Update', turn_index: 1, transcript: 'Bye' });
		say(connection, { type: 'Error', description: 'Too much sound' });
		connection.socket.close();
		await end;

		expect(shown(events)).toBe('Hello there. | Bye');
		expect(events).toContainEqual(expect.objectContaining({ type: 'error', message: 'Too much sound' }));
	});

	it('tells a refused key from another refusal', async () => {
		refuse = { status: 401, body: 'Invalid credentials.' };
		await expect(open('listen')).rejects.toMatchObject({ name: 'SttProviderAuthError', message: 'Invalid credentials.' });
		refuse = { status: 402, body: 'No credit left.' };
		await expect(open('listen')).rejects.toMatchObject({ name: 'SttProviderRequestError', message: 'No credit left.' });
	});

	it('shows what ElevenLabs hears and closes only after the last words came', async () => {
		const { connection, session, events, end, until } = await open('speech-to-text', { language: 'en' });
		expect(connection.url.pathname).toBe('/v1/speech-to-text/realtime');
		expect(Object.fromEntries(connection.url.searchParams)).toEqual({
			model_id: 'speech-to-text',
			audio_format: 'pcm_16000',
			language_code: 'en',
		});
		expect(connection.request.headers['xi-api-key']).toBe(key);

		await appendRealtimeAudio(session.id, audio);
		expect(await connection.next()).toEqual({ message_type: 'input_audio_chunk', audio_base_64: audio, commit: false });
		say(connection, { message_type: 'partial_transcript', text: 'One' }, { message_type: 'partial_transcript', text: 'One two' });
		say(connection, { message_type: 'committed_transcript', text: 'One, two.' }, { message_type: 'partial_transcript', text: 'Three' });
		await until(() => shown(events) === 'One, two. | Three');
		await finishRealtime(session.id);
		expect(await connection.next()).toEqual({ message_type: 'input_audio_chunk', audio_base_64: '', commit: true });
		expect(events.some((event) => event.type === 'closed')).toBe(false);
		say(connection, { message_type: 'committed_transcript', text: 'Three.' });
		await end;

		expect(shown(events)).toBe('One, two. | Three.');
	});

	it('joins the parts xAI sends into one text', async () => {
		const { connection, session, events, end } = await open('stt');
		expect(connection.url.pathname).toBe('/v1/stt');
		expect(connection.request.headers.authorization).toBe(`Bearer ${key}`);

		say(connection, { type: 'transcript.partial', text: 'One' }, { type: 'transcript.partial', text: 'One two', is_final: true });
		say(connection, { type: 'transcript.partial', text: 'three' });
		say(connection, { type: 'transcript.partial', text: 'One two three.', is_final: true, speech_final: true });
		say(connection, { type: 'transcript.partial', text: 'Four' });
		await finishRealtime(session.id);
		expect(await connection.next()).toEqual({ type: 'audio.done' });
		say(connection, { type: 'transcript.done', text: '' });
		await end;

		expect(events.flatMap((event) => (event.type === 'completed' ? event.transcript : []))).toEqual([
			'One',
			'One two',
			'One two three',
			'One two three.',
			'One two three. Four',
			'One two three. Four',
		]);
	});

	it('collects the final parts of Cartesia and closes when it is done', async () => {
		const { connection, session, events, end } = await open('stt-websocket', { language: 'it' });
		expect(connection.url.searchParams.get('language')).toBe('it');
		expect(connection.request.headers['x-api-key']).toBe(key);

		say(connection, { type: 'transcript', is_final: false, text: 'Bu' }, { type: 'transcript', is_final: true, text: 'Buon' });
		say(connection, { type: 'transcript', is_final: true, text: 'giorno' });
		await finishRealtime(session.id);
		expect(await connection.next()).toBe('close');
		say(connection, { type: 'done' });
		await end;

		expect(events.flatMap((event) => (event.type === 'completed' ? event.transcript : []))).toEqual(['Buongiorno']);
	});

	it.each([
		['transcriptions', '/v1/realtime?model=transcriptions', { type: 'transcription_session.update', session: { input_audio_format: 'pcm16', input_audio_transcription: { model: 'transcriptions', language: 'it', prompt: 'Kucedr' }, turn_detection: null } }],
		['transcriptions-intent', '/v1/realtime?intent=transcription', { type: 'session.update', session: { type: 'transcription', audio: { input: { format: { type: 'audio/pcm', rate: 16000 }, transcription: { model: 'transcriptions-intent', languages: ['it'], prompt: 'Kucedr' }, turn_detection: null } } } }],
		['transcription-session', '/v1?model=transcription-session', { type: 'transcription_session.update', session: { input_audio_format: 'pcm16', input_audio_transcription: { model: 'transcription-session', language: 'it', prompt: 'Kucedr' }, turn_detection: null } }],
	])('speaks the %s protocol from the first setting to the last word', async (modelId, address, setup) => {
		const { connection, session, events, end } = await open(modelId, { language: 'it', prompt: 'Kucedr' });
		expect(connection.request.url).toBe(address);
		expect(connection.request.headers.authorization).toBe(`Bearer ${key}`);
		expect(await connection.next()).toEqual(setup);

		await appendRealtimeAudio(session.id, audio);
		expect(await connection.next()).toEqual({ type: 'input_audio_buffer.append', audio });
		await finishRealtime(session.id);
		expect(await connection.next()).toEqual({ type: 'input_audio_buffer.commit' });
		const name = 'conversation.item.input_audio_transcription';
		say(connection, 'not json', { type: 'input_audio_buffer.committed', item_id: 'a' }, { type: 'error', error: { message: 'A small fault' } });
		say(connection, { type: `${name}.delta`, item_id: 'a', delta: 'Cia' }, { type: `${name}.delta`, item_id: 'a', delta: 'o' });
		say(connection, { type: `${name}.completed`, item_id: 'a', transcript: 'Ciao.' });
		await end;

		expect(events.map((event) => event.type)).toEqual(['started', 'committed', 'error', 'delta', 'delta', 'completed', 'closed']);
		expect(shown(events)).toBe('Ciao.');
	});

	it.each(['transcriptions', 'transcription-session'])('ends a %s session whose confirm is answered with an error, and says why', async (modelId) => {
		const { connection, session, events, end, until } = await open(modelId);
		const gone = new Promise((resolve) => connection.socket.once('close', resolve));
		say(connection, { type: 'error', error: { message: 'A small fault' } });
		await until(() => events.some((event) => event.type === 'error'));
		await finishRealtime(session.id);
		await connection.next();
		await connection.next();
		say(connection, { type: 'error', error: { message: 'Too little sound' } });
		await Promise.all([end, gone]);

		expect(events.slice(1).map((event) => (event.type === 'error' ? event.message : event.type))).toEqual(['A small fault', 'Too little sound', 'closed']);
		await expect(appendRealtimeAudio(session.id, audio)).rejects.toThrow('Unknown');
	});

	it.each(['listen', 'speech-to-text', 'stt', 'stt-websocket', 'transcriptions', 'transcription-session', 'duplex-asr'])(
		'says why the service of %s ended live dictation while the user spoke, once',
		async (modelId) => {
			greet = (socket) => modelId === 'duplex-asr' && socket.send(JSON.stringify({ header: { event: 'task-started' } }));
			const { connection, session, events, end } = await open(modelId);
			connection.socket.close(1011, 'Session too long');
			await end;

			expect(events.slice(1)).toEqual([
				{ type: 'error', sessionId: session.id, message: expect.stringContaining('Session too long') },
				{ type: 'closed', sessionId: session.id },
			]);
			await expect(appendRealtimeAudio(session.id, audio)).rejects.toThrow('Unknown');
		}
	);

	it('gives one reason when the service said it before it closed, and none when it closed as usual', async () => {
		const failing = await open('transcriptions');
		say(failing.connection, { type: 'error', error: { message: 'Out of credit' } });
		failing.connection.socket.close(1008, 'policy');
		await failing.end;
		expect(failing.events.slice(1).map((event) => (event.type === 'error' ? event.message : event.type))).toEqual(['Out of credit', 'closed']);

		connections = [];
		const ending = await open('transcriptions');
		ending.connection.socket.close(1000);
		await ending.end;
		expect(ending.events.slice(1)).toEqual([{ type: 'closed', sessionId: ending.session.id }]);
	});

	it('ends a session whose transcription failed and says why', async () => {
		for (const modelId of ['transcriptions', 'transcription-session']) {
			connections = [];
			const { connection, events, end } = await open(modelId);
			say(connection, { type: 'conversation.item.input_audio_transcription.failed', error: { message: 'Too noisy' } });
			await end;
			expect(events.slice(1)).toEqual([
				expect.objectContaining({ type: 'error', message: 'Too noisy' }),
				expect.objectContaining({ type: 'closed' }),
			]);
			connections[0].socket.terminate();
		}
	});

	it('waits for Alibaba to start the task before it takes sound', async () => {
		greet = (socket) => socket.send(JSON.stringify({ header: { event: 'task-started' } }));
		const { connection, session, events, end } = await open('duplex-asr', { language: 'it' });
		const start = (await connection.next()) as { header: { task_id: string }; payload: object };
		expect(connection.url.pathname).toBe('/api-ws/v1/inference');
		expect(start).toMatchObject({
			header: { action: 'run-task', streaming: 'duplex' },
			payload: { model: 'duplex-asr', parameters: { format: 'pcm', sample_rate: 16000, language_hints: ['it'] } },
		});

		const sentence = (sentence_id: number, text: string, extra: object = {}) => ({ header: { event: 'result-generated' }, payload: { output: { sentence: { sentence_id, text, ...extra } } } });
		say(connection, sentence(1, 'Uno'), sentence(1, 'Uno, due.'), sentence(2, 'x', { heartbeat: true }), sentence(2, 'Tre.'));
		await finishRealtime(session.id);
		expect(await connection.next()).toMatchObject({ header: { action: 'finish-task', task_id: start.header.task_id } });
		say(connection, { header: { event: 'task-finished' } });
		await end;

		expect(events.at(-2)).toMatchObject({ type: 'completed', transcript: 'Uno, due. Tre.' });
	});

	it('does not start when Alibaba refuses the task', async () => {
		greet = (socket) => socket.send(JSON.stringify({ header: { event: 'task-failed', error_message: 'Model not open' } }));

		await expect(open('duplex-asr')).rejects.toThrow('Model not open');
	});

	it.each(['listen', 'speech-to-text', 'stt', 'stt-websocket', 'transcriptions', 'transcription-session', 'duplex-asr'])(
		'ends a cancelled %s session once and takes no more sound',
		async (modelId) => {
			greet = (socket) => modelId === 'duplex-asr' && socket.send(JSON.stringify({ header: { event: 'task-started' } }));
			const { connection, session, events, end } = await open(modelId);
			const gone = new Promise((resolve) => connection.socket.once('close', resolve));

			await cancelRealtime(session.id);
			await Promise.all([end, gone]);

			expect(events.map((event) => event.type)).toEqual(['started', 'closed']);
			await expect(appendRealtimeAudio(session.id, audio)).rejects.toThrow('Unknown');
			await expect(finishRealtime(session.id)).rejects.toThrow('Unknown');
		}
	);

	it('takes only sound it was asked to take', async () => {
		const { session, connection } = await open('listen');

		await expect(appendRealtimeAudio(session.id, 'not base64!')).rejects.toThrow('Invalid');
		await expect(appendRealtimeAudio(session.id, 'A'.repeat(256 * 1024 + 4))).rejects.toThrow('Invalid');
		await expect(open('listen', { sampleRate: 1 })).rejects.toThrow('sample rate');

		expect(connection.received).toEqual([]);
		expect(connections).toHaveLength(1);
		await cancelRealtime(session.id);
	});

	it('opens nothing without a key, with an unknown model or without an adapter for it', async () => {
		await expect(open('unknown')).rejects.toMatchObject({ name: 'SttProviderUnsupportedError' });
		await expect(open('missing')).rejects.toMatchObject({ name: 'SttProviderUnsupportedError' });
		await expect(open('transcriptions-form')).rejects.toMatchObject({ name: 'SttProviderUnsupportedError' });
		deleteProvider('speech');
		await expect(open('listen')).rejects.toMatchObject({ name: 'SttProviderAuthError' });
		expect(connections).toEqual([]);
	});
});

describe('a recording', () => {
	it.each([
		['speech-to-text', { text: 'Ciao', language_code: 'it' }, { language: 'it' }],
		['stt', { segments: [{ text: 'Ci' }, { text: 'ao' }], language: 'it', duration: 3 }, { language: 'it', usage: { durationSeconds: 3 } }],
		['stt-websocket', { text: 'Ciao', language: 'it', duration: 3 }, { language: 'it', usage: { durationSeconds: 3 } }],
		['transcriptions-form', { text: 'Ciao' }, {}],
		['transcriptions', { text: 'Ciao', usage: { type: 'tokens', input_tokens: 4, output_tokens: 1, total_tokens: 5 } }, { usage: { inputTokens: 4, outputTokens: 1, totalTokens: 5 } }],
	])('is turned into text by %s with what it used', async (modelId, answer, metadata) => {
		fetcher.mockImplementation(async () => Response.json(answer));

		const result = await recording(modelId);

		expect(result).toMatchObject({ text: 'Ciao', metadata: { providerId: 'speech', modelId, ...metadata } });
		const file = (fetcher.mock.lastCall?.[1]?.body as FormData).get('file') as File;
		expect(await file.text()).toBe('some sound');
	});

	it.each(['listen', 'speech-to-text', 'stt', 'stt-websocket', 'transcriptions-form', 'transcriptions'])(
		'refused by %s tells a wrong key from another fault',
		async (modelId) => {
			fetcher.mockImplementation(async () => Response.json({ error: { message: 'Bad key' } }, { status: 401 }));
			await expect(recording(modelId)).rejects.toMatchObject({ name: 'SttProviderAuthError' });
			fetcher.mockImplementation(async () => Response.json({ error: { message: 'Too short' } }, { status: 400 }));
			await expect(recording(modelId)).rejects.not.toMatchObject({ name: 'SttProviderAuthError' });
			await expect(recording(modelId)).rejects.toThrow('Too short');
		}
	);

	it('that is not sound is not sent', async () => {
		const send = (sound: object) => recording('listen', { audio: { data: audio, encoding: 'base64', mimeType: 'audio/webm', ...sound } });
		await expect(send({ data: '' })).rejects.toThrow('required');
		await expect(send({ data: 'not base64!' })).rejects.toThrow('base64');
		await expect(send({ encoding: 'hex' })).rejects.toThrow('base64');
		await expect(recording('listen', { prompt: 'x'.repeat(2001) })).rejects.toThrow('prompt');
		await expect(recording('transcription-session')).rejects.toMatchObject({ name: 'SttProviderUnsupportedError' });
		expect(fetcher).not.toHaveBeenCalled();
	});
});
