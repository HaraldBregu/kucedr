import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { createAccountRealtimeSocket } from '../../../../src/main/models/adapters/realtime_voice/account';
import { buildRealtimeVoiceAdapter } from '../../../../src/main/models/adapters/realtime_voice';
import type { RealtimeVoiceAdapterEvent } from '../../../../src/main/models/adapters/realtime_voice/realtime_voice_types';
import { setAccountToken } from '../../../../src/main/cloud/token';

const mockSocket = { on: jest.fn() };
const mockCreate = jest.fn((..._args: unknown[]) => mockSocket);
jest.mock('../../../../src/main/models/adapters/realtime_voice/client', () => ({ createRealtimeSocket: (...args: unknown[]) => mockCreate(...args) }));

type Message = ReturnType<typeof JSON.parse>;

let server: WebSocketServer;
let socket: WebSocket;
let asked: { url: string; authorization?: string };
let heard: Message[];
let binary: Buffer[];
let events: RealtimeVoiceAdapterEvent[];
let onMessage: (message: Message) => void;

const tools = [{ id: 'read', description: 'Reads a file.', schema: { type: 'object' } }] as never;
const history = [
	{ role: 'user' as const, text: 'Hi' },
	{ role: 'assistant' as const, text: 'Hello' },
];
const say = (...messages: unknown[]): void => messages.forEach((message) => socket.send(JSON.stringify(message)));
const until = async (check: () => boolean): Promise<void> => {
	for (let count = 0; count < 400 && !check(); count += 1) await new Promise((resolve) => setTimeout(resolve, 5));
	expect(check()).toBe(true);
};
const of = (type: RealtimeVoiceAdapterEvent['type']): Message[] => events.filter((event) => event.type === type);

beforeEach(async () => {
	heard = [];
	binary = [];
	events = [];
	server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
	await new Promise((resolve) => server.once('listening', resolve));
	server.on('connection', (client, request) => {
		socket = client;
		asked = { url: request.url ?? '', authorization: request.headers.authorization };
		client.on('message', (data, isBinary) => {
			if (isBinary) return void binary.push(data as Buffer);
			const message = JSON.parse(String(data)) as Message;
			heard.push(message);
			onMessage(message);
		});
		onMessage({ connected: true });
	});
});
afterEach(async () => {
	for (const client of server.clients) client.terminate();
	await new Promise((resolve) => server.close(resolve));
	jest.restoreAllMocks();
});

const connect = (protocol: string, extra: { apiKey?: string; options?: Record<string, unknown>; signal?: AbortSignal; contextForTurn?: (text: string) => Promise<string> } = {}) => {
	const { apiKey = 'key', signal, ...request } = extra;
	const log = events;
	const model = {
		id: 'model-1',
		name: 'Model One',
		metadata: {
			protocol,
			socketUrl: `ws://127.0.0.1:${(server.address() as AddressInfo).port}/{region}`,
			inputs: {
				region: { default: 'eu', enum: ['eu', 'us'], title: 'Region' },
				voice: { default: 'model-voice' },
				listen_model: { default: 'flux-general' },
				think_model: { default: 'open_ai/gpt-4o/mini' },
			},
		},
	} as never;
	return buildRealtimeVoiceAdapter({ id: 'maker', name: 'Maker', apiKey }, model).connect(
		{ modelId: 'model-1', voice: ' ', instructions: 'Be kind.', tools, history, ...request },
		(event) => void log.push(event),
		signal
	);
};

describe.each(['agent', 'bidi', 'realtime-beta'])('%s', (protocol) => {
	const greet = { agent: { type: 'Welcome' }, bidi: undefined, 'realtime-beta': undefined }[protocol];
	const refuse = { agent: { type: 'Error', description: 'No credits.' }, bidi: { error: { message: 'No credits.' } }, 'realtime-beta': { type: 'error', error: { message: 'No credits.' } } }[protocol];

	it('asks nobody without a key and refuses a server that is not on the list', async () => {
		onMessage = () => undefined;
		await expect(connect(protocol, { apiKey: '' })).rejects.toThrow('Maker');
		await expect(connect(protocol, { options: { region: 'evil.test' } })).rejects.toThrow('Region');
		await expect(connect(protocol, { options: { region: 'asia' } })).rejects.toThrow('Region');
		expect(server.clients.size).toBe(0);
	});

	it('tells why the provider refused the session and closes', async () => {
		onMessage = (message) => {
			if (message.connected && greet) say(greet);
			if (!message.connected) say(refuse);
		};
		await expect(connect(protocol)).rejects.toThrow('No credits.');
		await until(() => server.clients.size === 0);
	});

	it('closes when the user stops while it connects', async () => {
		onMessage = () => undefined;
		const controller = new AbortController();
		const work = connect(protocol, { signal: controller.signal });
		work.catch(() => undefined);
		await until(() => server.clients.size === 1);
		controller.abort();
		await expect(work).rejects.toThrow();
		await until(() => server.clients.size === 0);
	});
});

describe('voice agent', () => {
	beforeEach(() => {
		onMessage = (message) => {
			if (message.connected) say({ type: 'Welcome' });
			if (message.type === 'Settings') say({ type: 'SettingsApplied' });
		};
	});

	it('opts out of model training and hands over the chat, the tools and the models', async () => {
		const connection = await connect('agent', { options: { region: 'us' } });

		expect(asked).toEqual({ url: '/us', authorization: 'Token key' });
		expect(heard[0]).toMatchObject({
			type: 'Settings',
			mip_opt_out: true,
			agent: {
				listen: { provider: { type: 'deepgram', version: 'v2', model: 'flux-general' } },
				think: {
					provider: { type: 'open_ai', model: 'gpt-4o/mini' },
					prompt: 'Be kind.',
					functions: [{ name: 'read', description: 'Reads a file.', parameters: { type: 'object' } }],
				},
				speak: { provider: { type: 'deepgram', model: 'model-voice' } },
				context: { messages: [{ type: 'History', role: 'user', content: 'Hi' }, { type: 'History', role: 'assistant', content: 'Hello' }] },
			},
		});
		await connection.stop();
	});

	it('turns what is said, heard and called into one conversation', async () => {
		const connection = await connect('agent');
		say({ type: 'UserStartedSpeaking' }, { type: 'ConversationText', role: 'user', content: 'Read it.' });
		say({ type: 'FunctionCallRequest', functions: [{ id: 'c1', name: 'read', arguments: '{"path":"a"}', client_side: true }, { id: 'c2', name: 'theirs', client_side: false }] });
		await until(() => of('tool_call').length === 1);
		await connection.addToolResult('c1', 'text');
		await connection.addToolResult('c1', 'twice');
		await connection.addToolResult('c2', 'not ours');
		say({ type: 'ConversationText', role: 'assistant', content: 'It says' }, { type: 'ConversationText', role: 'assistant', content: 'text.' });
		socket.send(Buffer.from([1, 2, 3, 4]));
		say({ type: 'AgentAudioDone' });
		await until(() => of('response_done').length === 1);

		expect(of('user_transcript_final')).toEqual([expect.objectContaining({ transcript: 'Read it.' })]);
		expect(of('tool_call')).toEqual([expect.objectContaining({ callId: 'c1', name: 'read', arguments: '{"path":"a"}' })]);
		expect(of('assistant_transcript_final')).toEqual([expect.objectContaining({ transcript: 'It says text.' })]);
		expect(of('assistant_audio_delta')).toEqual([expect.objectContaining({ audio: 'AQIDBA==' })]);
		expect(new Set(events.map((event) => ('responseId' in event ? event.responseId : undefined)).filter(Boolean)).size).toBe(1);
		await until(() => heard.some(({ type }) => type === 'FunctionCallResponse'));
		expect(heard.filter(({ type }) => type === 'FunctionCallResponse')).toEqual([{ type: 'FunctionCallResponse', id: 'c1', name: 'read', content: 'text' }]);
		await connection.stop();
	});

	it('gives no result to a call the provider took back', async () => {
		const connection = await connect('agent');
		say({ type: 'FunctionCallRequest', functions: [{ id: 'c1', name: 'read', client_side: true }] }, { type: 'FunctionCallCancelled', functions: [{ id: 'c1', name: 'read' }] });
		await until(() => of('tool_call_cancel').length === 1);
		await connection.addToolResult('c1', 'late');
		await connection.appendAudio('AQI=');
		await until(() => binary.length === 1);

		expect(of('tool_call')[0].arguments).toBe('{}');
		expect(heard.some(({ type }) => type === 'FunctionCallResponse')).toBe(false);
		expect(binary[0]).toEqual(Buffer.from([1, 2]));
		await connection.stop();
		await expect(connection.appendAudio('AQI=')).rejects.toThrow('Maker');
	});

	it('tells a normal end from a broken one', async () => {
		const connection = await connect('agent');
		await connection.stop();
		await until(() => of('closed').length === 1);
		expect(of('error')).toEqual([]);

		await connect('agent');
		socket.close(1011, 'Think provider failed');
		await until(() => of('error').length === 1);
		expect(of('error')[0].message).toContain('Think provider failed');
		expect(of('closed')).toHaveLength(1);
	});
});

describe('bidirectional voice', () => {
	beforeEach(() => {
		onMessage = (message) => {
			if (message.setup) say({ setupComplete: {} });
		};
	});

	it('hands over the instructions, the tools and the chat', async () => {
		const connection = await connect('bidi', { options: { thinking_level: 'low' } });
		await until(() => heard.length === 2);

		expect(asked.url).toBe('/eu?key=key');
		expect(heard[0].setup).toMatchObject({
			model: 'models/model-1',
			generationConfig: { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'model-voice' } } }, thinkingConfig: { thinkingLevel: 'low' } },
			systemInstruction: { parts: [{ text: 'Be kind.' }] },
			tools: [{ functionDeclarations: [{ name: 'read', parametersJsonSchema: { type: 'object' } }] }],
		});
		expect(heard[1].clientContent.turns).toEqual([{ role: 'user', parts: [{ text: 'Hi' }] }, { role: 'model', parts: [{ text: 'Hello' }] }]);
		await connection.stop();
	});

	it('turns what is said, heard and called into one conversation', async () => {
		const connection = await connect('bidi');
		say(
			{ voiceActivity: { type: 'ACTIVITY_START' } },
			{ serverContent: { inputTranscription: { text: 'Read ' } } },
			{ serverContent: { inputTranscription: { text: 'it.' } } },
			{ voiceActivity: { type: 'ACTIVITY_END' } },
			{ toolCall: { functionCalls: [{ id: 'c1', name: 'read', args: { path: 'a' } }] } }
		);
		await until(() => of('tool_call').length === 1);
		await connection.addToolResult('c1', 'text');
		await connection.addToolResult('unknown', 'text');
		say(
			{ serverContent: { outputTranscription: { text: 'It says ' }, modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: 'AQI=' } }, { inlineData: { mimeType: 'image/png', data: 'no' } }] } } },
			{ serverContent: { outputTranscription: { text: 'text.' } } },
			{ serverContent: { turnComplete: true, interactionStatus: 'IN_PROGRESS' } },
			{ serverContent: { turnComplete: true } }
		);
		await until(() => of('response_done').length === 1);

		expect(of('user_transcript_final').at(-1)).toMatchObject({ transcript: 'Read it.' });
		expect(new Set(of('user_transcript_final').map(({ itemId }) => itemId)).size).toBe(1);
		expect(of('tool_call')[0]).toMatchObject({ callId: 'c1', name: 'read', arguments: '{"path":"a"}' });
		expect(of('assistant_transcript_final')).toEqual([expect.objectContaining({ transcript: 'It says text.' })]);
		expect(of('assistant_audio_delta')).toEqual([expect.objectContaining({ audio: 'AQI=' })]);
		expect(heard.filter(({ toolResponse }) => toolResponse)).toEqual([{ toolResponse: { functionResponses: [{ id: 'c1', name: 'read', response: { result: 'text' } }] } }]);
		await connection.stop();
	});

	it('ends the reply the user talks over and takes back its calls', async () => {
		const connection = await connect('bidi');
		say({ toolCall: { functionCalls: [{ id: 'c1', name: 'read' }] } }, { toolCallCancellation: { ids: ['c1'] } }, { serverContent: { outputTranscription: { text: 'I was' } } }, { serverContent: { interrupted: true } });
		await until(() => of('response_done').length === 1);
		await connection.addToolResult('c1', 'late');
		await connection.interrupt();
		await connection.appendAudio('AQI=');
		await until(() => heard.some(({ realtimeInput }) => realtimeInput?.audio));

		expect(of('tool_call_cancel')).toEqual([{ type: 'tool_call_cancel', callId: 'c1' }]);
		expect(of('assistant_transcript_final')).toEqual([expect.objectContaining({ transcript: 'I was' })]);
		expect(heard.some(({ toolResponse }) => toolResponse)).toBe(false);
		expect(heard.some(({ clientContent }) => clientContent?.turns.length === 0)).toBe(false);
		await connection.stop();
	});

	it('sends what it remembers only for the words said last, and once', async () => {
		const contextForTurn = jest.fn(async (text: string) => (text === 'ab' ? 'A fact.' : text === 'a' ? 'Old.' : 'A fact.'));
		const connection = await connect('bidi', { contextForTurn });
		say({ serverContent: { inputTranscription: { text: 'a' } } }, { serverContent: { inputTranscription: { text: 'b' } } });
		await until(() => heard.some(({ realtimeInput }) => realtimeInput?.text?.includes('A fact.')));
		say({ serverContent: { inputTranscription: { text: 'c' } } });
		await until(() => contextForTurn.mock.calls.length === 3);
		await connection.appendAudio('AQI=');
		await until(() => heard.some(({ realtimeInput }) => realtimeInput?.audio));

		expect(heard.filter(({ realtimeInput }) => realtimeInput?.text?.includes('A fact.'))).toHaveLength(1);
		await connection.stop();
	});
});

describe('beta voice', () => {
	beforeEach(() => {
		onMessage = (message) => {
			if (message.type === 'session.update') say({ type: 'session.updated' });
		};
	});

	it('hands over the chat in the instructions and sends sound at the rate the provider takes', async () => {
		const connection = await connect('realtime-beta', { options: { temperature: 0.4, seed: 'no' } });

		expect(asked).toEqual({ url: '/eu?model=model-1', authorization: 'Bearer key' });
		expect(heard[0]).toMatchObject({ type: 'session.update', session: { temperature: 0.4, tools: [{ type: 'function', function: { name: 'read' } }] } });
		expect(heard[0].session.seed).toBeUndefined();
		expect(heard[0].session.instructions).toBe('Be kind.\n\nConversation history (user): Hi\n\nConversation history (assistant): Hello');
		const samples = Buffer.alloc(12);
		[0, 300, 600, 900, 1200, 1500].forEach((value, index) => samples.writeInt16LE(value, index * 2));
		await connection.appendAudio(samples.subarray(0, 5).toString('base64'));
		await connection.appendAudio(samples.subarray(5).toString('base64'));
		await until(() => Buffer.concat(heard.filter(({ type }) => type === 'input_audio_buffer.append').map(({ audio }) => Buffer.from(audio, 'base64'))).length === 8);
		const sent = Buffer.concat(heard.filter(({ type }) => type === 'input_audio_buffer.append').map(({ audio }) => Buffer.from(audio, 'base64')));
		expect([0, 2, 4, 6].map((offset) => sent.readInt16LE(offset))).toEqual([0, 450, 900, 1350]);
		await connection.stop();
	});

	it('understands the older names of the sound events', async () => {
		const connection = await connect('realtime-beta');
		socket.send('not json');
		say(
			{ type: 'response.created', response: { id: 'r1' } },
			{ type: 'response.audio.delta', response_id: 'r1', item_id: 'i1', delta: 'AQI=' },
			{ type: 'response.audio_transcript.done', response_id: 'r1', item_id: 'i1', transcript: 'Yes.' },
			{ type: 'response.done', response: { id: 'r1', status: 'completed', usage: { input_tokens: 3 } } }
		);
		await until(() => of('response_done').length === 1);

		expect(of('assistant_audio_delta')).toEqual([expect.objectContaining({ audio: 'AQI=' })]);
		expect(of('assistant_transcript_final')).toEqual([expect.objectContaining({ transcript: 'Yes.' })]);
		expect(of('usage')).toEqual([{ type: 'usage', usage: { input_tokens: 3 } }]);
		await connection.stop();
	});
});

describe('voice of a Kucedr account', () => {
	const provider = { id: 'kucedr', name: 'Kucedr', apiKey: 'account' };
	const model = { id: 'gpt-realtime-2.1-mini', name: 'Realtime', url: 'https://cloud.test/ai' } as never;

	afterEach(() => setAccountToken(() => null, Promise.resolve()));

	it('talks to OpenAI with a key for one session and reports what each reply used', async () => {
		setAccountToken(() => 'account-token', Promise.resolve());
		const post = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ value: 'short-lived' })));
		await createAccountRealtimeSocket(provider, model);

		expect(post.mock.calls[0][0]).toBe('https://cloud.test/ai/realtime/client_secrets');
		expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'short-lived' }), expect.objectContaining({ url: 'https://api.openai.com/v1' }));
		const listener = mockSocket.on.mock.calls.find(([name]) => name === 'event')?.[1];
		listener({ type: 'response.created', response: { id: 'r1' } });
		listener({ type: 'response.done', response: { id: 'r1' } });
		expect(post).toHaveBeenCalledTimes(1);
		listener({ type: 'response.done', response: { id: 'r1', usage: { total_tokens: 12 } } });

		const [url, init] = post.mock.calls[1];
		expect(url).toBe('https://cloud.test/ai/realtime/usage');
		expect(new Headers(init?.headers).get('authorization')).toBe('Bearer account-token');
		expect(JSON.parse(String(init?.body))).toEqual({ model: 'gpt-realtime-2.1-mini', usage: { total_tokens: 12 } });
	});

	it('opens nothing when the allowance is used up', async () => {
		const post = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ error: 'No tokens left.' }), { status: 402 }));
		await expect(createAccountRealtimeSocket(provider, model)).rejects.toThrow('No tokens left.');
		post.mockResolvedValueOnce(new Response('{}'));
		await expect(createAccountRealtimeSocket(provider, model)).rejects.toThrow('Kucedr');
		expect(mockCreate).not.toHaveBeenCalled();
	});
});
