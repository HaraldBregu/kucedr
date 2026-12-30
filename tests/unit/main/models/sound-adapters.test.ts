jest.mock('node:timers/promises', () => ({
	setTimeout: async (_ms: number, _value: unknown, options?: { signal?: AbortSignal }) => options?.signal?.throwIfAborted(),
}));

import type { AddressInfo } from 'node:net';
import { WebSocketServer } from 'ws';
import {
	generateMusic,
	MusicProviderAuthError,
	MusicProviderRequestError,
	MusicProviderUnsupportedError,
} from '../../../../src/main/models/adapters/tta';
import {
	buildSpeechAdapter,
	SpeechProviderAuthError,
	SpeechProviderRequestError,
	SpeechProviderUnsupportedError,
} from '../../../../src/main/models/adapters/tts';
import { base64, FakeProvider, file, model } from './provider';

const API = 'https://api.maker.test/v1';
const FILE = 'https://files.maker.test/sound.mp3';
const hex = Buffer.from('sound').toString('hex');
const sound = { base64: base64('sound'), mimeType: 'audio/mpeg' };

type Case = {
	metadata?: object;
	key?: string;
	options?: Record<string, unknown>;
	submit: string;
	auth: [string, RegExp];
	body: unknown;
	answers: () => unknown[];
	next?: [string, unknown[]];
	type?: string;
	empty?: unknown;
};

const bearer: [string, RegExp] = ['authorization', /^Bearer key$/];
const settle = async <T>(work: Promise<T>): Promise<T> => {
	work.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(20_000);
	return work;
};
const served = ({ submit, answers, next }: Case): Record<string, unknown[]> => ({
	[submit]: answers(),
	...(next ? { [next[0]]: structuredClone(next[1]) } : {}),
	[FILE]: [file('sound', 'audio/mpeg')],
});
const checkSent = (provider: FakeProvider, { submit, auth, body }: Case): void => {
	expect(provider.sent[0]).toMatchObject({ url: submit, method: 'POST' });
	expect(provider.sent[0].body).toEqual(body);
	const [header, value] = auth;
	for (const { url, headers } of provider.sent)
		if (url === FILE) expect([...headers.keys()]).toEqual([]);
		else expect([url, headers.get(header)]).toEqual([url, expect.stringMatching(value)]);
};

beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }));
afterEach(() => {
	jest.useRealTimers();
	jest.restoreAllMocks();
});

const music: Record<string, Case> = {
	music: {
		options: { output_format: 'mp3_44100', music_length_ms: 3000 },
		submit: `${API}/music?output_format=mp3_44100`,
		auth: ['xi-api-key', /^key$/],
		body: { prompt: 'rain', music_length_ms: 3000, model_id: 'model-1' },
		answers: () => [file('sound', 'audio/mpeg')],
	},
	'sound-generation': {
		options: { enable_logging: false, duration_seconds: 2 },
		submit: `${API}/sound-generation?enable_logging=false`,
		auth: ['xi-api-key', /^key$/],
		body: { text: 'rain', duration_seconds: 2, model_id: 'model-1' },
		answers: () => [file('sound', 'audio/mpeg')],
	},
	interactions: {
		options: { images: [{ type: 'image', data: 'YQ==' }], seed: 1 },
		submit: `${API}/interactions`,
		auth: ['x-goog-api-key', /^key$/],
		body: { seed: 1, model: 'model-1', input: [{ type: 'text', text: 'rain' }, { type: 'image', data: 'YQ==' }] },
		answers: () => [{ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Here.' }, { type: 'audio', data: sound.base64 }] }] }],
		empty: { status: 'cancelled' },
	},
	task: {
		key: 'access:secret',
		options: { duration: 5 },
		submit: `${API}/v1/audio/text-to-audio`,
		auth: ['authorization', /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/],
		body: { duration: 5, prompt: 'rain' },
		answers: () => [{ code: 0, data: { task_id: 't1', task_status: 'submitted' } }],
		next: [
			`${API}/v1/audio/text-to-audio/t1`,
			[{ code: 0, data: { task_id: 't1', task_status: 'processing' } }, { code: 0, data: { task_id: 't1', task_status: 'succeed', task_result: { audios: [{ url_mp3: FILE }] } } }],
		],
		empty: { code: 1201, message: 'Bad prompt.' },
	},
	jobs: {
		metadata: { endpoint: 'text-to-music/{model}' },
		options: { duration_s: 5 },
		submit: `${API}/media/text-to-music/model-1`,
		auth: ['x-api-key', /^key$/],
		body: { duration_s: 5, prompt: 'rain' },
		answers: () => [{ id: 'job 1', status: 'queued' }],
		next: [`${API}/media/jobs/job%201`, [{ id: 'job 1', status: 'running' }, { status: 'completed', output: { audio: { url: FILE } } }]],
		empty: { status: 'failed', error: 'No credits.' },
	},
	'music-generation': {
		options: { stream: true, reference_audio: 'https://i.test/a.mp3', lyrics: 'la' },
		submit: `${API}/music_generation`,
		auth: bearer,
		body: { lyrics: 'la', model: 'model-1', prompt: 'rain', stream: false, output_format: 'hex', audio_url: 'https://i.test/a.mp3' },
		answers: () => [{ data: { audio: hex }, base_resp: { status_code: 0 } }],
		empty: { base_resp: { status_code: 1008, status_msg: 'No balance.' } },
	},
	'text-to-audio-form': {
		metadata: { endpoint: '/audio/{model}' },
		options: { duration: 20, output_format: 'mp3', extra: [] },
		submit: `${API}/audio/model-1`,
		auth: bearer,
		body: { prompt: 'rain', output_format: 'mp3', duration: '20' },
		answers: () => [file('sound', 'audio/mpeg')],
	},
};
const compose = (protocol: string, row: Partial<Case>) =>
	generateMusic({ model: model(protocol, API, row.metadata), apiKey: row.key ?? 'key', prompt: 'rain', options: row.options });

describe('music and sounds', () => {
	const rows = Object.entries(music);

	it.each(rows)('%s: sends the prompt and brings the sound back without giving the key to others', async (protocol, row) => {
		const provider = new FakeProvider(served(row));
		await expect(settle(compose(protocol, row))).resolves.toEqual(sound);
		checkSent(provider, row);
	});

	it.each(rows.filter(([, { next }]) => next))('%s: keeps asking for an ordered sound while a check or the download fails for a moment, and orders it once', async (protocol, row) => {
		const answers = served(row);
		const passing = (): unknown[] => [new Response('busy', { status: 503 }), new TypeError('fetch failed')];
		const status = row.next?.[0] ?? '';
		const provider = new FakeProvider({ ...answers, [status]: [...passing(), ...answers[status]], [FILE]: [...passing(), ...answers[FILE]] });
		await expect(settle(compose(protocol, row))).resolves.toEqual(sound);
		expect(provider.sent.filter(({ url }) => url === row.submit)).toHaveLength(1);
	});

	it.each(rows)('%s: places an order that failed only once', async (protocol, row) => {
		const provider = new FakeProvider({ [row.submit]: [new Response('busy', { status: 503 }), new TypeError('fetch failed'), ...row.answers()] });
		await expect(settle(compose(protocol, row))).rejects.toThrow(/503.*busy/);
		expect(provider.sent).toHaveLength(1);
		await expect(settle(compose(protocol, row))).rejects.toThrow('fetch failed');
		expect(provider.sent).toHaveLength(2);
	});

	it.each(rows)('%s: tells a refused key from a failed request', async (protocol, row) => {
		new FakeProvider({ [row.submit]: [new Response('no', { status: 401 }), new Response('slow down', { status: 429 }), ...(row.empty ? [row.empty] : [])] });
		await expect(settle(compose(protocol, row))).rejects.toBeInstanceOf(MusicProviderAuthError);
		await expect(settle(compose(protocol, row))).rejects.toThrow(/429.*slow down/);
		if (row.empty) await expect(settle(compose(protocol, row))).rejects.toBeInstanceOf(MusicProviderRequestError);
	});

	it.each(rows)('%s: asks nobody without a key', async (protocol, row) => {
		const provider = new FakeProvider({});
		await expect(settle(compose(protocol, { ...row, key: '' }))).rejects.toBeInstanceOf(MusicProviderAuthError);
		expect(provider.sent).toEqual([]);
	});

	it('downloads a sound that comes as an address and names a wave file as one', async () => {
		const submit = `${API}/music_generation`;
		new FakeProvider({ [submit]: [{ data: { audio: FILE } }, { data: { audio: hex } }], [FILE]: [file('sound', 'audio/mpeg')] });
		await expect(settle(compose('music-generation', { options: { output_format: 'url' } }))).resolves.toEqual(sound);
		await expect(settle(compose('music-generation', { options: { audio_setting: { format: 'wav' } } }))).resolves.toEqual({ ...sound, mimeType: 'audio/wav' });
	});

	it('refuses a model that declares no protocol or no address', async () => {
		await expect(settle(compose('constructor', {}))).rejects.toBeInstanceOf(MusicProviderUnsupportedError);
		await expect(settle(compose('jobs', {}))).rejects.toBeInstanceOf(MusicProviderRequestError);
	});
});

const defaults = (...path: string[]) => ({ inputs: { [path[0]]: path[1] ? { properties: { [path[1]]: { default: 'model-voice' } } } : { default: 'model-voice' } } });
const speech: Record<string, Case> = {
	'audio-speech': {
		metadata: defaults('voice'),
		options: { speed: 1.2, instructions: 'calm', temperature: 1 },
		submit: `${API}/audio/speech`,
		auth: bearer,
		body: { model: 'model-1', input: 'Hello', voice: 'VOICE', instructions: 'calm', speed: 1.2, response_format: 'mp3', stream_format: 'audio' },
		answers: () => [file('sound')],
	},
	'text-to-speech': {
		metadata: defaults('voice_id'),
		options: { output_format: 'mp3_44100', enable_logging: false, stability: 0.5 },
		submit: `${API}/text-to-speech/VOICE?output_format=mp3_44100&enable_logging=false`,
		auth: ['xi-api-key', /^key$/],
		body: { text: 'Hello', model_id: 'model-1', stability: 0.5 },
		answers: () => [file('sound', 'audio/mpeg')],
	},
	'text-to-dialogue': {
		metadata: defaults('voice_id'),
		submit: `${API}/text-to-dialogue`,
		auth: ['xi-api-key', /^key$/],
		body: { inputs: [{ text: 'Hello', voice_id: 'VOICE' }], model_id: 'model-1' },
		answers: () => [file('sound', 'audio/mpeg')],
	},
	tts: {
		metadata: { inputs: { voice_id: { default: 'model-voice' }, language: { default: 'en' } } },
		options: { speed: 1 },
		submit: `${API}/tts`,
		auth: bearer,
		body: { speed: 1, text: 'Hello', voice_id: 'VOICE', language: 'en', with_timestamps: false },
		answers: () => [file('sound')],
	},
	'tts-bytes': {
		metadata: defaults('voice'),
		options: { model_id: 'other', transcript: 'other', language: 'en' },
		submit: `${API}/tts/bytes`,
		auth: bearer,
		body: {
			model_id: 'model-1',
			transcript: 'Hello',
			voice: { mode: 'id', id: 'VOICE' },
			language: 'en',
			output_format: { container: 'mp3', sample_rate: 44_100, bit_rate: 128_000 },
		},
		answers: () => [file('sound', 'audio/mpeg; charset=x')],
	},
	'tts-bytes-2026-08-14': {
		metadata: defaults('voice'),
		options: { output_format: { container: 'wav', sample_rate: 16_000 } },
		submit: `${API}/tts/bytes`,
		auth: bearer,
		body: { model_id: 'model-1', transcript: 'Hello', voice: 'VOICE', output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 16_000 } },
		answers: () => [file('sound', 'audio/wav')],
		type: 'audio/wav',
	},
	speak: {
		metadata: defaults('voice'),
		options: { encoding: 'mp3', callback: { no: 1 }, tag: ['a', 'b'] },
		submit: `${API}/speak?mip_opt_out=true&model=VOICE&encoding=mp3&tag=a&tag=b`,
		auth: ['authorization', /^Token key$/],
		body: { text: 'Hello' },
		answers: () => [file('sound', 'audio/mpeg')],
	},
	'generate-content': {
		metadata: defaults('voiceName'),
		options: { languageCode: 'it-IT', speechMetadata: { style: 'calm' } },
		submit: `${API}/models/model-1:generateContent`,
		auth: ['x-goog-api-key', /^key$/],
		body: {
			contents: [{ parts: [{ text: 'Hello' }] }],
			generationConfig: { responseModalities: ['AUDIO'], speechConfig: { languageCode: 'it-IT', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'VOICE' } } } },
		},
		answers: () => [{ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/mpeg', data: sound.base64 } }] } }] }],
		empty: { candidates: [] },
	},
	'generate-content-voice': {
		metadata: defaults('voiceName'),
		options: { speechMetadata: { style: 'calm' } },
		submit: `${API}/models/model-1:generateContent`,
		auth: ['x-goog-api-key', /^key$/],
		body: {
			contents: [{ parts: [{ text: 'Hello', speech_metadata: { style: 'calm' } }] }],
			generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: 'VOICE' } } },
		},
		answers: () => [{ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/mpeg', data: sound.base64 } }] } }] }],
		empty: { candidates: [] },
	},
	t2a: {
		metadata: defaults('voice_setting', 'voice_id'),
		options: { stream: true, output_format: 'url', voice_setting: { speed: 1 }, audio_setting: { bitrate: 128_000 }, language_boost: 'auto' },
		submit: `${API}/t2a_v2`,
		auth: bearer,
		body: {
			model: 'model-1',
			text: 'Hello',
			stream: false,
			output_format: 'hex',
			voice_setting: { speed: 1, voice_id: 'VOICE' },
			audio_setting: { bitrate: 128_000, format: 'mp3' },
			language_boost: 'auto',
		},
		answers: () => [{ data: { audio: hex }, base_resp: { status_code: 0 } }],
		empty: { base_resp: { status_code: 2013, status_msg: 'Invalid voice.' } },
	},
	jobs: {
		metadata: { ...defaults('voice_preset'), endpoint: 'text-to-speech/{model}' },
		options: { speed: 1 },
		submit: `${API}/media/text-to-speech/model-1`,
		auth: ['x-api-key', /^key$/],
		body: { speed: 1, script: 'Hello', voice_preset: 'VOICE' },
		answers: () => [{ id: 'j1', status: 'queued' }],
		next: [`${API}/media/jobs/j1`, [{ status: 'completed', output: { audio: { url: FILE } } }]],
		empty: {},
	},
	'speech-synthesizer': {
		options: { sample_rate: 24_000 },
		submit: 'https://api.maker.test/api/v1/services/audio/tts/SpeechSynthesizer',
		auth: bearer,
		body: { model: 'model-1', input: { sample_rate: 24_000, text: 'Hello', voice: 'VOICE', format: 'mp3' } },
		answers: () => [{ output: { audio: { url: FILE } } }],
		empty: { message: 'Throttled.' },
	},
};
const speak = (protocol: string, row: Partial<Case>, voice?: string) =>
	Promise.resolve().then(() =>
		buildSpeechAdapter({ id: 'maker', name: 'Maker', apiKey: row.key ?? 'key', baseURL: API, protocol }, 'Model One').synthesize({
			text: 'Hello',
			voice,
			providerId: 'maker',
			modelId: 'model-1',
			metadata: { documentationUrl: '', inputs: {}, ...row.metadata } as never,
			options: row.options,
		})
	);
const withVoice = (row: Case, voice: string): Case => JSON.parse(JSON.stringify({ ...row, auth: [] }).replaceAll('VOICE', voice));

describe('speech', () => {
	const rows = Object.entries(speech);

	it.each(rows)('%s: speaks with the picked voice and brings the sound back', async (protocol, row) => {
		const expected = { ...row, ...withVoice(row, 'picked'), auth: row.auth, answers: row.answers };
		const provider = new FakeProvider(served(expected));

		await expect(settle(speak(protocol, row, 'picked'))).resolves.toMatchObject({
			audio: sound.base64,
			mimeType: row.type ?? 'audio/mpeg',
			metadata: { providerId: 'maker', providerName: 'Maker', modelId: 'model-1' },
		});
		checkSent(provider, expected);
	});

	it.each(rows.filter(([protocol]) => protocol !== 'speech-synthesizer'))('%s: speaks with the voice of the model when none is picked', async (protocol, row) => {
		const expected = { ...row, ...withVoice(row, 'model-voice'), auth: row.auth, answers: row.answers };
		const provider = new FakeProvider(served(expected));
		await settle(speak(protocol, row));
		checkSent(provider, expected);
	});

	it.each(rows)('%s: tells a refused key from a failed request', async (protocol, row) => {
		const { submit } = withVoice(row, 'picked');
		new FakeProvider({ [submit]: [new Response('no', { status: 401 }), new Response('slow down', { status: 429 }), ...(row.empty ? [row.empty] : [])] });
		await expect(settle(speak(protocol, row, 'picked'))).rejects.toBeInstanceOf(SpeechProviderAuthError);
		await expect(settle(speak(protocol, row, 'picked'))).rejects.toThrow('slow down');
		if (row.empty) await expect(settle(speak(protocol, row, 'picked'))).rejects.toBeInstanceOf(SpeechProviderRequestError);
	});

	it('makes a playable file of raw samples', async () => {
		const answer = (mimeType: string) => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType, data: base64('abcd') } }] } }] });
		new FakeProvider({ [speech['generate-content'].submit]: [answer('audio/L16;codec=pcm;rate=16000'), answer('audio/pcm')] });

		const { audio, mimeType } = await settle(speak('generate-content', {}));
		const wave = Buffer.from(audio, 'base64');

		expect(mimeType).toBe('audio/wav');
		expect([wave.toString('latin1', 0, 4), wave.toString('latin1', 8, 16), wave.toString('latin1', 36, 40)]).toEqual(['RIFF', 'WAVEfmt ', 'data']);
		expect([wave.readUInt32LE(4), wave.readUInt32LE(24), wave.readUInt32LE(28), wave.readUInt32LE(40)]).toEqual([40, 16_000, 32_000, 4]);
		expect(wave.subarray(44).toString()).toBe('abcd');
		expect(Buffer.from((await settle(speak('generate-content', {}))).audio, 'base64').readUInt32LE(24)).toBe(24_000);
	});

	it('names a refused key that comes with a good answer', async () => {
		new FakeProvider({ [`${API}/t2a_v2`]: [{ base_resp: { status_code: 1004, status_msg: 'login fail' } }] });
		await expect(settle(speak('t2a', {}, 'picked'))).rejects.toBeInstanceOf(SpeechProviderAuthError);
		await expect(settle(speak('t2a', {}))).rejects.toBeInstanceOf(SpeechProviderRequestError);
	});

	it('refuses a model with a protocol it does not know', async () => {
		await expect(settle(speak('constructor', {}))).rejects.toBeInstanceOf(SpeechProviderUnsupportedError);
	});
});

describe('speech over a socket', () => {
	const serve = async (answer: (send: (value: unknown) => void, close: () => void) => void) => {
		jest.useRealTimers();
		const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
		await new Promise((resolve) => server.once('listening', resolve));
		const heard: { url?: string; key?: string; messages: unknown[] } = { messages: [] };
		server.on('connection', (socket, request) => {
			heard.url = request.url;
			heard.key = String(request.headers['xi-api-key']);
			socket.on('message', (message) => {
				const value = JSON.parse(String(message));
				heard.messages.push(value);
				if (value.close_socket) answer((item) => socket.send(typeof item === 'string' ? item : JSON.stringify(item)), () => socket.close());
			});
		});
		const adapter = buildSpeechAdapter(
			{ id: 'maker', name: 'Maker', apiKey: 'key', baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, protocol: 'text-to-dialogue-stream' },
			'Model One'
		);
		const work = adapter.synthesize({ text: 'Hello', voice: 'picked', providerId: 'maker', modelId: 'model-1', options: { seed: 4, output_format: 'mp3_44100' } });
		return { heard, work, stop: () => new Promise((resolve) => server.close(resolve)) };
	};

	it('puts the pieces together in order', async () => {
		const { heard, work, stop } = await serve((send) => {
			send({ audio: base64('so') });
			send('not json');
			send({ audio: base64('und') });
			send({ is_final: true });
		});
		await expect(work).resolves.toMatchObject({ audio: sound.base64, mimeType: 'audio/mpeg' });
		await stop();
		expect(heard.key).toBe('key');
		expect(heard.url).toContain('seed=4');
		expect(heard.url).not.toContain('key=key');
		expect(heard.messages).toEqual([{ voices: ['picked'] }, { inputs: [{ text: 'Hello', voice_id: 'picked' }] }, { close_socket: true }]);
	});

	it('fails when the socket closes early or tells an error', async () => {
		const early = await serve((send, close) => {
			send({ audio: base64('so') });
			close();
		});
		await expect(early.work).rejects.toThrow('Maker');
		await early.stop();
		const refused = await serve((send) => send({ error: 'quota_exceeded' }));
		await expect(refused.work).rejects.toThrow('quota_exceeded');
		await refused.stop();
	});
});
