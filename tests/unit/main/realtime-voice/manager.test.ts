import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { KeyedMutex } from '../../../../src/main/agent/mutex';
import type {
	RealtimeVoiceAdapterEventHandler,
	RealtimeVoiceAdapterRequest,
	RealtimeVoiceConnection,
} from '../../../../src/main/models/adapters/realtime_voice';
import { loadMessagesBySessionId } from '../../../../src/main/agent/session/session_load_messages_by_session_id';
import { toTextContent } from '../../../../src/main/agent/session/session_to_text_content';
import { realtimeVoiceConversationFactory } from '../../../../src/main/agent/realtime_voice/conversation';
import {
	RealtimeVoiceManager,
	type ResolvedRealtimeVoiceConfiguration,
} from '../../../../src/main/agent/realtime_voice/manager';
import * as recordings from '../../../../src/main/agent/recordings/end';
import { buildWorkspace } from '../../../../src/main/workspaces/build';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { workspaceScope } from '../../../../src/main/workspaces/scope';

class FakeConnection implements RealtimeVoiceConnection {
	readonly audio: string[] = [];
	readonly toolResults: Array<{ callId: string; output: string }> = [];
	interrupts = 0;
	stops = 0;
	append: (audio: string) => Promise<void> = async (audio) => {
		this.audio.push(audio);
	};

	appendAudio(audio: string): Promise<void> {
		return this.append(audio);
	}

	async interrupt(): Promise<void> {
		this.interrupts += 1;
	}

	async addToolResult(callId: string, output: string): Promise<void> {
		this.toolResults.push({ callId, output });
	}

	async stop(): Promise<void> {
		this.stops += 1;
	}
}

const configuration: ResolvedRealtimeVoiceConfiguration = {
	provider: {
		id: 'openai',
		name: 'OpenAI',
		apiKey: 'key',
		baseURL: 'https://api.openai.com/v1',
	},
	model: { id: 'gpt-realtime-2.1', name: 'GPT Realtime 2.1', metadata: { protocol: 'realtime' } },
	modelId: 'gpt-realtime-2.1',
	voice: 'marin',
	instructions: 'Help the user.',
	tools: [],
};

describe('RealtimeVoiceManager', () => {
	it('retrieves relevant memory separately from voice instructions before connecting', async () => {
		const memoryContext = jest.fn(async () => 'Remembered preference: concise answers');
		const connect = jest.fn(async (_request: RealtimeVoiceAdapterRequest) => new FakeConnection());
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({ connect }),
			resolveConfiguration: async () => configuration,
			memoryContext,
			createConversation: () => ({
				history: [{ role: 'user', text: 'How should we write the report?' }],
				beginUserTurn: () => undefined,
				finalizeUserTurn: () => undefined,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: () => undefined,
		});
		await manager.start(1, { chatSessionId: 'memory-session' });
		expect(memoryContext).toHaveBeenCalledWith('How should we write the report?', 'memory-session');
		expect(connect.mock.calls[0][0]).toMatchObject({
			instructions: configuration.instructions,
			history: [
				{ role: 'user', text: expect.stringContaining('Remembered preference: concise answers') },
				{ role: 'user', text: 'How should we write the report?' },
			],
		});
	});

	it('accepts refined final transcripts for one user item and ignores exact duplicates', async () => {
		let emit: RealtimeVoiceAdapterEventHandler = () => undefined;
		const finalizeUserTurn = jest.fn();
		const events: Array<{ type: string; transcript?: string }> = [];
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({
				connect: async (_request, handler) => {
					emit = handler;
					return new FakeConnection();
				},
			}),
			resolveConfiguration: async () => configuration,
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: (_windowId, event) => events.push(event),
		});
		await manager.start(1, { chatSessionId: 'chat' });
		for (const transcript of [
			'Hello.',
			'Hello, what is two plus two?',
			'Hello, what is two plus two?',
		]) {
			emit({ type: 'user_transcript_final', itemId: 'user-1', transcript });
		}
		expect(finalizeUserTurn.mock.calls).toEqual([
			['user-1', 'Hello.'],
			['user-1', 'Hello, what is two plus two?'],
		]);
		expect(
			events.filter((event) => event.type === 'user_turn').map((event) => event.transcript)
		).toEqual(['Hello.', 'Hello, what is two plus two?']);
		await manager.stopAll();
	});

	it('replaces voice markers with final user transcripts while streaming UI events', async () => {
		const connection = new FakeConnection();
		let adapterEmit: RealtimeVoiceAdapterEventHandler = () => undefined;
		const createAdapter = jest.fn(() => ({
			connect: async (
				_request: RealtimeVoiceAdapterRequest,
				emit: RealtimeVoiceAdapterEventHandler
			) => {
				adapterEmit = emit;
				return connection;
			},
		}));
		const events: Array<{ type: string; transcript?: string; status?: string }> = [];
		const begunUserTurns: string[] = [];
		const finalizedUserTurns: Array<{ itemId: string; transcript: string }> = [];
		const assistantTurns: string[] = [];
		const manager = new RealtimeVoiceManager({
			createAdapter,
			resolveConfiguration: async () => configuration,
			createConversation: () => ({
				history: [],
				beginUserTurn: (itemId) => begunUserTurns.push(itemId),
				finalizeUserTurn: (itemId, transcript) => finalizedUserTurns.push({ itemId, transcript }),
				addAssistantTranscript: (text) => assistantTurns.push(text),
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: (_windowId, event) => events.push(event),
		});

		const session = await manager.start(7, { chatSessionId: 'chat' });
		expect(createAdapter).toHaveBeenCalledWith(configuration.provider, configuration.model);
		adapterEmit({ type: 'response_started', responseId: 'response-1' });
		expect(events.at(-1)).toEqual({ type: 'state', sessionId: session.id, status: 'thinking' });
		adapterEmit({ type: 'input_speech_stopped', itemId: 'user-1' });
		adapterEmit({
			type: 'user_transcript_final',
			itemId: 'user-1',
			transcript: '  Show the message I sent.  ',
		});
		adapterEmit({
			type: 'user_transcript_final',
			itemId: 'user-1',
			transcript: 'Show the message I sent.',
		});
		adapterEmit({
			type: 'assistant_transcript_final',
			itemId: 'assistant-1',
			responseId: 'response-1',
			transcript: 'Hello there.',
		});
		adapterEmit({ type: 'response_started', responseId: 'response-2' });
		expect(events.filter((event) => event.type === 'state').at(-1)?.status).toBe('thinking');
		adapterEmit({
			type: 'assistant_audio_delta',
			itemId: 'assistant-2',
			responseId: 'response-2',
			audio: 'AAAA',
		});
		adapterEmit({ type: 'response_started', responseId: 'response-2' });
		expect(events.filter((event) => event.type === 'state').at(-1)?.status).toBe('speaking');
		adapterEmit({ type: 'input_speech_started', itemId: 'user-2' });
		adapterEmit({
			type: 'assistant_transcript_final',
			itemId: 'assistant-1',
			responseId: 'response-1',
			transcript: 'Hello there.',
		});

		expect(begunUserTurns).toEqual(['user-1']);
		expect(finalizedUserTurns).toEqual([
			{ itemId: 'user-1', transcript: 'Show the message I sent.' },
		]);
		expect(assistantTurns).toEqual(['Hello there.']);
		expect(connection.interrupts).toBe(1);
		expect(events).toContainEqual({ type: 'user_turn', sessionId: session.id, itemId: 'user-1' });
		expect(events).toContainEqual({
			type: 'user_turn',
			sessionId: session.id,
			itemId: 'user-1',
			transcript: 'Show the message I sent.',
		});
	});

	it('answers its own window alone, in the workspace it was started in, and nobody once it ended', async () => {
		const connection = new FakeConnection();
		let emit: RealtimeVoiceAdapterEventHandler = () => undefined;
		const heard: string[] = [];
		const events: string[] = [];
		const ended = jest.spyOn(recordings, 'endRecordings');
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({
				connect: async (_request, handler) => {
					emit = handler;
					return connection;
				},
			}),
			resolveConfiguration: async () => configuration,
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn: (_itemId, transcript) => void heard.push(`${transcript} ${currentWorkspace().id}`),
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
				addUsage: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: (_windowId, event) => events.push(event.type),
		});
		const session = await workspaceScope.run(buildWorkspace('project', os.tmpdir(), os.tmpdir()), () => manager.start(1, { chatSessionId: 'chat' }));
		emit({ type: 'user_transcript_final', itemId: 'user-1', transcript: 'Hello' });
		expect(heard).toEqual(['Hello project']);

		await manager.appendAudio(2, session.id, 'AAAA');
		await manager.interrupt(2, session.id);
		await manager.stop(2, session.id);
		expect([connection.audio, connection.interrupts, connection.stops]).toEqual([[], 0, 0]);
		expect(() => manager.appendAudio(1, session.id, 'not base64!')).toThrow('Invalid realtime voice audio chunk.');
		await manager.appendAudio(1, session.id, 'AAAA');
		expect(connection.audio).toEqual(['AAAA']);

		expect(ended).not.toHaveBeenCalled();
		await manager.stop(1, session.id);
		expect(ended).toHaveBeenCalledWith(session.id);
		emit({ type: 'user_transcript_final', itemId: 'user-2', transcript: 'Too late' });
		expect(heard).toEqual(['Hello project']);
		expect(events.at(-1)).toBe('closed');
	});

	it('bounds queued input while an adapter send is pending', async () => {
		const connection = new FakeConnection();
		let release = (): void => undefined;
		connection.append = () => new Promise<void>((resolve) => (release = resolve));
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({ connect: async () => connection }),
			resolveConfiguration: async () => configuration,
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn: () => undefined,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: () => undefined,
		});
		const session = await manager.start(1, { chatSessionId: 'chat' });
		const first = manager.appendAudio(1, session.id, 'A'.repeat(150_000));
		expect(() => manager.appendAudio(1, session.id, 'A'.repeat(150_000))).toThrow('queue is full');
		await Promise.resolve();
		release();
		await first;
	});

	it('invalidates and closes a late connection when concurrent starts target one window', async () => {
		const pending: Array<{
			resolve(connection: RealtimeVoiceConnection): void;
			emit: RealtimeVoiceAdapterEventHandler;
		}> = [];
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({
				connect: (_request, emit) =>
					new Promise((resolve) => {
						pending.push({ resolve, emit });
					}),
			}),
			resolveConfiguration: async () => configuration,
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn: () => undefined,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: () => undefined,
		});

		const firstStart = manager.start(3, { chatSessionId: 'first' });
		for (let attempt = 0; attempt < 10 && pending.length < 1; attempt += 1) {
			await Promise.resolve();
		}
		const secondStart = manager.start(3, { chatSessionId: 'second' });
		for (let attempt = 0; attempt < 10 && pending.length < 2; attempt += 1) {
			await Promise.resolve();
		}
		expect(pending).toHaveLength(2);

		const lateFirst = new FakeConnection();
		const current = new FakeConnection();
		pending[0].resolve(lateFirst);
		pending[1].resolve(current);
		await expect(firstStart).rejects.toThrow('stopped during connection');
		const second = await secondStart;
		expect(lateFirst.stops).toBe(1);

		await manager.stop(3, second.id);
		expect(current.stops).toBe(1);
	});

	it('lets the latest invocation win when configurations resolve out of order', async () => {
		const resolvers: Array<(value: typeof configuration) => void> = [];
		const connections: FakeConnection[] = [];
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({
				connect: async () => {
					const connection = new FakeConnection();
					connections.push(connection);
					return connection;
				},
			}),
			resolveConfiguration: () => new Promise((resolve) => resolvers.push(resolve)),
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn: () => undefined,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: () => undefined,
		});

		const first = manager.start(8, { chatSessionId: 'first' });
		const second = manager.start(8, { chatSessionId: 'second' });
		expect(resolvers).toHaveLength(2);
		resolvers[1](configuration);
		const current = await second;
		resolvers[0](configuration);
		await expect(first).rejects.toThrow('superseded');
		expect(connections).toHaveLength(1);

		await manager.stop(8, current.id);
	});

	it('invalidates a pending start when its window closes before configuration resolves', async () => {
		let resolveConfiguration = (_value: typeof configuration): void => undefined;
		const connect = jest.fn(async () => new FakeConnection());
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({ connect }),
			resolveConfiguration: () => new Promise((resolve) => (resolveConfiguration = resolve)),
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn: () => undefined,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: () => undefined,
		});

		const starting = manager.start(9, { chatSessionId: 'chat' });
		await manager.stopWindow(9);
		resolveConfiguration(configuration);
		await expect(starting).rejects.toThrow('superseded');
		expect(connect).not.toHaveBeenCalled();
	});

	it('aborts adapter setup immediately when its window closes', async () => {
		let setupSignal: AbortSignal | undefined;
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({
				connect: (_request, _emit, signal) => {
					setupSignal = signal;
					return new Promise((_resolve, reject) => {
						signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
					});
				},
			}),
			resolveConfiguration: async () => configuration,
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn: () => undefined,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: () => undefined,
		});

		const starting = manager.start(10, { chatSessionId: 'chat' });
		for (let attempt = 0; attempt < 10 && !setupSignal; attempt += 1) await Promise.resolve();
		await manager.stopWindow(10);

		expect(setupSignal?.aborted).toBe(true);
		await expect(starting).rejects.toThrow('stopped');
	});

	it('does not open an adapter after being stopped during memory retrieval', async () => {
		let resolveMemory = (_memory: string): void => undefined;
		const memoryContext = jest.fn(
			() => new Promise<string>((resolve) => (resolveMemory = resolve))
		);
		const connect = jest.fn(async () => new FakeConnection());
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({ connect }),
			resolveConfiguration: async () => configuration,
			memoryContext,
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn: () => undefined,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: () => undefined,
		});
		const starting = manager.start(10, { chatSessionId: 'chat' });
		for (let attempt = 0; attempt < 10 && !memoryContext.mock.calls.length; attempt += 1)
			await Promise.resolve();
		expect(memoryContext).toHaveBeenCalledTimes(1);
		await manager.stopWindow(10);
		resolveMemory('Remembered context');
		await expect(starting).rejects.toThrow('stopped');
		expect(connect).not.toHaveBeenCalled();
	});

	it('emits a terminal closed event even if adapter shutdown fails', async () => {
		const connection = new FakeConnection();
		connection.stop = async () => {
			throw new Error('Shutdown failed.');
		};
		const events: Array<{ type: string; sessionId: string }> = [];
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({ connect: async () => connection }),
			resolveConfiguration: async () => configuration,
			createConversation: () => ({
				history: [],
				beginUserTurn: () => undefined,
				finalizeUserTurn: () => undefined,
				addAssistantTranscript: () => undefined,
				addToolCall: () => undefined,
				addToolResult: () => undefined,
			}),
			resources: new KeyedMutex(),
			emit: (_windowId, event) => events.push(event),
		});
		const session = await manager.start(10, { chatSessionId: 'chat' });
		await expect(manager.stop(10, session.id)).rejects.toThrow('Shutdown failed.');
		expect(events.at(-1)).toEqual({ type: 'closed', sessionId: session.id });
		await manager.stop(10, session.id);
		expect(events.filter((event) => event.type === 'closed')).toHaveLength(1);
	});

	it('starts each voice session without earlier history', async () => {
		const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-voice-manager-'));
		const requests: RealtimeVoiceAdapterRequest[] = [];
		const adapterEmits: RealtimeVoiceAdapterEventHandler[] = [];
		const manager = new RealtimeVoiceManager({
			createAdapter: () => ({
				connect: async (request, emit) => {
					requests.push(request);
					adapterEmits.push(emit);
					return new FakeConnection();
				},
			}),
			resolveConfiguration: async () => configuration,
			createConversation: realtimeVoiceConversationFactory({
				location: path.join(temporaryRoot, 'agent'),
				workspace: buildWorkspace('default', temporaryRoot, path.join(temporaryRoot, 'agent')),
			}),
			resources: new KeyedMutex(),
			emit: () => undefined,
		});
		const firstChat = '11111111-1111-4111-8111-111111111111';
		const secondChat = '22222222-2222-4222-8222-222222222222';
		try {
			const first = await manager.start(11, { chatSessionId: firstChat });
			expect(requests[0].history).toEqual([]);
			adapterEmits[0]({ type: 'input_speech_stopped', itemId: 'user-1' });
			adapterEmits[0]({
				type: 'user_transcript_final',
				itemId: 'user-1',
				transcript: 'Remember this question.',
			});
			adapterEmits[0]({
				type: 'assistant_transcript_final',
				itemId: 'assistant-1',
				responseId: 'response-1',
				transcript: 'I will remember this answer.',
			});
			await manager.stop(11, first.id);

			const restarted = await manager.start(11, { chatSessionId: firstChat });
			expect(requests[1].history).toEqual([]);
			await manager.stop(11, restarted.id);

			const isolated = await manager.start(11, { chatSessionId: secondChat });
			expect(requests[2].history).toEqual([]);
			await manager.stop(11, isolated.id);
		} finally {
			await manager.stopAll();
			fs.rmSync(temporaryRoot, { recursive: true, force: true });
		}
	});
});

describe('what is kept of a voice conversation', () => {
	const chatSessionId = '11111111-1111-4111-8111-111111111111';
	let temporaryRoot: string;
	let emit: RealtimeVoiceAdapterEventHandler;
	let manager: RealtimeVoiceManager;
	let kept: () => string[];
	const say = (itemId: string, delta: string, responseId = 'response-1'): void =>
		emit({ type: 'assistant_transcript_delta', itemId, responseId, delta });

	beforeEach(() => {
		temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-voice-kept-'));
		const workspace = buildWorkspace('default', temporaryRoot, path.join(temporaryRoot, 'agent'));
		const converse = realtimeVoiceConversationFactory({ location: path.join(temporaryRoot, 'agent'), workspace });
		manager = new RealtimeVoiceManager({
			createAdapter: () => ({
				connect: async (_request, handler) => {
					emit = handler;
					return new FakeConnection();
				},
			}),
			resolveConfiguration: async () => configuration,
			createConversation: (chat, model) => {
				const conversation = converse(chat, model);
				kept = () =>
					loadMessagesBySessionId(conversation.persistenceSessionId!, workspace.sessions).map(
						({ role, content }) => `${role}: ${toTextContent(content)}`
					);
				return conversation;
			},
			resources: new KeyedMutex(),
			emit: () => undefined,
		});
	});
	afterEach(async () => {
		await manager.stopAll();
		fs.rmSync(temporaryRoot, { recursive: true, force: true });
	});

	it.each(['talks over it', 'presses stop'])('is the part of a reply that was spoken when the user %s, once', async (how) => {
		const session = await manager.start(1, { chatSessionId });
		emit({ type: 'response_started', responseId: 'response-1' });
		say('assistant-1', 'The first step ');
		say('assistant-1', 'is easy.');
		if (how === 'presses stop') await manager.interrupt(1, session.id);
		else emit({ type: 'input_speech_started', itemId: 'user-1' });
		expect(kept()).toEqual(['assistant: The first step is easy.']);
		say('assistant-1', ' Nobody heard this.');
		emit({ type: 'assistant_transcript_final', itemId: 'assistant-1', responseId: 'response-1', transcript: 'The first step is easy. Nobody heard this.' });
		await manager.stop(1, session.id);
		expect(kept()).toEqual(['assistant: The first step is easy.']);
	});

	it('is the last words of both sides when it ends in the middle of a reply', async () => {
		const session = await manager.start(1, { chatSessionId });
		emit({ type: 'input_speech_stopped', itemId: 'user-1' });
		emit({ type: 'user_transcript_update', itemId: 'user-1', transcript: 'What is the' });
		emit({ type: 'user_transcript_update', itemId: 'user-1', transcript: 'What is the first step?' });
		emit({ type: 'response_started', responseId: 'response-1' });
		say('assistant-1', 'It is easy.');
		await manager.stop(1, session.id);
		expect(kept()).toEqual(['user: What is the first step?', 'assistant: It is easy.']);
	});

	it('is every reply once when it was finished', async () => {
		const session = await manager.start(1, { chatSessionId });
		say('assistant-1', 'It is easy.');
		emit({ type: 'assistant_transcript_final', itemId: 'assistant-1', responseId: 'response-1', transcript: 'It is easy.' });
		emit({ type: 'input_speech_started', itemId: 'user-1' });
		await manager.stop(1, session.id);
		expect(kept()).toEqual(['assistant: It is easy.']);
	});
});

it('rejects late tool effects from a response interrupted before its first tool event', async () => {
	let emit: RealtimeVoiceAdapterEventHandler = () => undefined;
	const run = jest.fn(() => 'unexpected');
	const connection = new FakeConnection();
	const results: unknown[] = [];
	const manager = new RealtimeVoiceManager({
		createAdapter: () => ({
			connect: async (_request, handler) => {
				emit = handler;
				return connection;
			},
		}),
		resolveConfiguration: async () => ({
			...configuration,
			tools: [
				{
					id: 'probe',
					capability: { effects: ['read'] },
					name: 'Probe',
					description: 'Probe',
					schema: { type: 'object' },
					timeoutMs: 1000,
					maxOutputBytes: 1000,
					parseInput: (input) => input as Record<string, unknown>,
					run,
				},
			],
		}),
		createConversation: () => ({
			history: [],
			beginUserTurn: () => undefined,
			finalizeUserTurn: () => undefined,
			addAssistantTranscript: () => undefined,
			addToolCall: () => undefined,
			addToolResult: (call) => results.push(call.result),
		}),
		resources: new KeyedMutex(),
		emit: () => undefined,
	});
	const session = await manager.start(3, { chatSessionId: 'chat' });
	emit({ type: 'response_started', responseId: 'old' });
	await manager.interrupt(3, session.id);
	emit({
		type: 'tool_call',
		callId: 'late',
		itemId: 'late',
		responseId: 'old',
		name: 'probe',
		arguments: '{}',
	});
	await new Promise((resolve) => setImmediate(resolve));
	expect(run).not.toHaveBeenCalled();
	expect(results).toEqual([expect.objectContaining({ isError: true })]);
	expect(connection.toolResults).toEqual([]);
	await manager.stopAll();
});
