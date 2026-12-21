import * as catalog from '../../../../../src/main/models';
import { LlmContextOverflowError } from '../../../../../src/main/models/adapters/llm';
import { runModelTurn } from '../../../../../src/main/agent/runner/run_model_turn';
import type { ModelTurnStream } from '../../../../../src/main/agent/runner/run_model_turn';
import type { ResolvedProvider } from '../../../../../src/shared/provider_types';
import { KeyedLimiter } from '../../../../../src/main/agent/limiter';

describe('runModelTurn', () => {
	it('reports context alongside tool call events while retaining calls for execution', async () => {
		const stream = jest.fn(() =>
			(async function* () {
				yield { type: 'model_tool_call_start' as const, id: 'bash-call', name: 'bash' };
				yield {
					type: 'model_tool_call_args_delta' as const,
					id: 'bash-call',
					jsonDelta: '{"command":"pwd"}',
				};
				yield { type: 'model_call_end' as const, model: 'model', stopReason: 'tool_use' };
			})()
		);
		const generator = runModelTurn(
			{ task: 'chat', message: 'where am I' },
			{ id: 'test', apiKey: 'key' } as ResolvedProvider,
			'model',
			'system',
			[{ role: 'user', content: 'where am I' }],
			[{ id: 'bash' } as never],
			new AbortController().signal,
			{},
			{ stream } as ModelTurnStream
		);
		const emitted = [];
		let turn;
		while (true) {
			const next = await generator.next();
			if (next.done) {
				turn = next.value;
				break;
			}
			emitted.push(next.value);
		}
		expect(emitted.map((event) => event.type)).toEqual(['context_usage', 'model_tool_call_start', 'model_tool_call_args_delta', 'model_call_end']);
		expect(turn.toolCalls).toEqual([
			{ id: 'bash-call', name: 'bash', args: { command: 'pwd' } },
		]);
	});

	it('adds privacy-safe timing and retry counters to the terminal model event', async () => {
		const stream = jest.fn(() =>
			(async function* () {
				yield { type: 'model_call_start' as const, model: 'model' };
				yield { type: 'model_call_delta' as const, delta: 'answer' };
				yield {
					type: 'model_call_end' as const,
					model: 'model',
					stopReason: 'end_turn',
					usage: { inputTokens: 2, outputTokens: 1 },
					durationMs: 5,
					firstTokenLatencyMs: 2,
				};
			})()
		);
		const events = runModelTurn(
			{ task: 'chat', message: 'hello' },
			{ id: 'test', apiKey: 'key' } as ResolvedProvider,
			'model',
			'system',
			[{ role: 'user', content: 'hello' }],
			[],
			new AbortController().signal,
			{},
			{ stream } as ModelTurnStream
		);
		const emitted = [];
		for await (const event of events) emitted.push(event);

		expect(emitted.at(-1)).toMatchObject({
			type: 'model_call_end',
			retryCount: 0,
			durationMs: expect.any(Number),
			firstTokenLatencyMs: expect.any(Number),
		});
		expect(stream).toHaveBeenCalledWith(expect.objectContaining({ streaming: true }));
	});

	it('forwards non-streaming transport mode without changing the event contract', async () => {
		const stream = jest.fn(() =>
			(async function* () {
				yield { type: 'model_call_start' as const, model: 'model' };
				yield { type: 'model_call_delta' as const, delta: 'answer' };
				yield { type: 'model_call_end' as const, model: 'model', stopReason: 'end_turn' };
			})()
		);
		const events = runModelTurn(
			{ task: 'chat', message: 'hello' },
			{ id: 'test', apiKey: 'key' } as ResolvedProvider,
			'model',
			'system',
			[{ role: 'user', content: 'hello' }],
			[],
			new AbortController().signal,
			{},
			{ stream } as ModelTurnStream,
			'',
			[],
			false
		);
		for await (const _event of events) void _event;

		expect(stream).toHaveBeenCalledWith(expect.objectContaining({ streaming: false }));
	});

	it('reports the exact fitted system prompt accepted by the model turn', async () => {
		const stream = jest.fn(() =>
			(async function* () {
				yield { type: 'model_call_end' as const, model: 'model', stopReason: 'end_turn' };
			})()
		);
		const onContextAccepted = jest.fn();
		const events = runModelTurn(
			{ task: 'chat', message: 'hello' },
			{ id: 'test', apiKey: 'key' } as ResolvedProvider,
			'model',
			'Base system prompt',
			[{ role: 'user', content: 'hello' }],
			[],
			new AbortController().signal,
			{},
			{ stream } as ModelTurnStream,
			'Protected runtime prompt',
			[],
			true,
			undefined,
			onContextAccepted
		);
		for await (const _event of events) void _event;

		expect(onContextAccepted).toHaveBeenCalledWith(
			'Base system prompt\n\nProtected runtime prompt'
		);
		expect(stream).toHaveBeenCalledWith(
			expect.objectContaining({
				systemPrompt: 'Base system prompt\n\nProtected runtime prompt',
			})
		);
	});

	it('does not retry an unchanged request after context overflow', async () => {
		const error = new LlmContextOverflowError('context too long');
		const stream = jest.fn(() => ({
			[Symbol.asyncIterator]: () => ({
				next: () => Promise.reject(error),
			}),
		}));
		const events = runModelTurn(
			{ task: 'chat', message: 'hello' },
			{ id: 'test', apiKey: 'key' } as ResolvedProvider,
			'model',
			'system',
			[{ role: 'user', content: 'hello' }],
			[],
			new AbortController().signal,
			{},
			{ stream } as ModelTurnStream
		);

		await expect(events.next()).resolves.toMatchObject({ value: { type: 'context_usage' } });
		await expect(events.next()).rejects.toBe(error);
		expect(stream).toHaveBeenCalledTimes(1);
	});

	it('retries transient failures at most twice before succeeding', async () => {
		let attempt = 0;
		const stream = jest.fn(() =>
			(async function* () {
				attempt += 1;
				if (attempt < 3) throw { status: 429, headers: { 'retry-after': '0' } };
				yield { type: 'model_call_start' as const, model: 'model' };
				yield { type: 'model_call_end' as const, model: 'model', stopReason: 'end_turn' };
			})()
		);
		const events = runModelTurn(
			{ task: 'chat', message: 'hello' },
			{ id: 'test', apiKey: 'key' } as ResolvedProvider,
			'model',
			'system',
			[{ role: 'user', content: 'hello' }],
			[],
			new AbortController().signal,
			{},
			{ stream } as ModelTurnStream
		);
		const emitted = [];
		for await (const event of events) emitted.push(event);

		expect(stream).toHaveBeenCalledTimes(3);
		expect(emitted.at(-1)).toMatchObject({ type: 'model_call_end', retryCount: 2 });
	});

	it('stops after the second retry when transient failures continue', async () => {
		const error = { status: 503, headers: { 'retry-after': '0' } };
		const stream = jest.fn(() =>
			(async function* () {
				yield* [];
				throw error;
			})()
		);
		const events = runModelTurn(
			{ task: 'chat', message: 'hello' },
			{ id: 'test', apiKey: 'key' } as ResolvedProvider,
			'model',
			'system',
			[{ role: 'user', content: 'hello' }],
			[],
			new AbortController().signal,
			{},
			{ stream } as ModelTurnStream
		);

		await expect(events.next()).resolves.toMatchObject({ value: { type: 'context_usage' } });
		await expect(events.next()).resolves.toMatchObject({ value: { type: 'model_retry', attempt: 2 } });
		await expect(events.next()).resolves.toMatchObject({ value: { type: 'model_retry', attempt: 3 } });
		await expect(events.next()).rejects.toBe(error);
		expect(stream).toHaveBeenCalledTimes(3);
	});

	it('records provider queue delay after acquiring the shared provider limiter', async () => {
		const limiter = new KeyedLimiter(1);
		const blocker = await limiter.acquire('test');
		const stream = jest.fn(() =>
			(async function* () {
				yield { type: 'model_call_start' as const, model: 'model' };
				yield { type: 'model_call_end' as const, model: 'model', stopReason: 'end_turn' };
			})()
		);
		const events = runModelTurn(
			{ task: 'chat', message: 'hello' },
			{ id: 'test', apiKey: 'key' } as ResolvedProvider,
			'model',
			'system',
			[{ role: 'user', content: 'hello' }],
			[],
			new AbortController().signal,
			{},
			{ stream } as ModelTurnStream,
			'',
			[],
			true,
			limiter
		);
		await expect(events.next()).resolves.toMatchObject({ value: { type: 'context_usage' } });
		const pending = events.next();
		blocker.release();

		await expect(pending).resolves.toMatchObject({
			value: {
				type: 'provider_queue_metrics',
				providerId: 'test',
				queueDelayMs: expect.any(Number),
			},
		});
		for await (const _event of events) void _event;
	});
});


it.each([undefined, { inputTokens: 0, outputTokens: 0 }])('retains estimates when provider usage is missing or initialized to zero', async (usage) => {
	const stream = async function* () {
		yield { type: 'model_call_delta' as const, delta: 'abcdef' };
		yield { type: 'model_call_end' as const, model: 'model', usage };
	};
	const emitted = [];
	for await (const event of runModelTurn({ task: 'chat', message: 'hello' }, { id: 'test', apiKey: '' } as ResolvedProvider, 'model', 'system', [{ role: 'user', content: 'hello' }], [], new AbortController().signal, {}, { stream })) emitted.push(event);
	expect(emitted.at(-1)).toMatchObject({ type: 'model_call_end', usage: { context: { estimated: true, inputTokens: expect.any(Number), outputTokens: 2 } } });
});

it('keeps input and output within a catalog context window', async () => {
	const find = jest.spyOn(catalog, 'findModel').mockReturnValue({
		metadata: { contextWindow: 4096 },
	} as never);
	const stream = jest.fn(async function* () {
		yield { type: 'model_call_end' as const, model: 'catalog-model', usage: { inputTokens: 20, outputTokens: 1 } };
	});
	try {
		for await (const _event of runModelTurn({ task: 'chat', message: 'hello' }, { id: 'test', apiKey: '' } as ResolvedProvider, 'catalog-model', 'system', [{ role: 'user', content: 'hello' }], [], new AbortController().signal, {}, { stream })) void _event;
		expect(stream).toHaveBeenCalledWith(expect.objectContaining({ maxTokens: 1024 }));
	} finally {
		find.mockRestore();
	}
});

it.each([
	{ historyBytes: 400, compacts: false },
	{ historyBytes: 5400, compacts: true },
])('uses the accepted model input budget for $historyBytes bytes of history', async ({ historyBytes, compacts }) => {
	const find = jest.spyOn(catalog, 'findModel').mockReturnValue({
		metadata: { contextWindow: 4096 },
	} as never);
	const stream = jest.fn(async function* () {
		yield { type: 'model_call_end' as const, model: 'catalog-model' };
	});
	const history = [{ role: 'user' as const, content: 'x'.repeat(historyBytes) }];
	const projected = [{ role: 'summary' as const, content: 'Condensed older messages.' }];
	const compact = jest.fn(async () => ({ summary: 'Condensed older messages.', userIndex: 1, messages: projected }));
	try {
		const events = [];
		for await (const event of runModelTurn(
			{ task: 'chat', message: 'hello' }, { id: 'test', apiKey: '' } as ResolvedProvider,
			'catalog-model', 'system', history, [], new AbortController().signal, {}, { stream },
			'', [], true, undefined, undefined, undefined, compact
		)) events.push(event);
		expect(compact).toHaveBeenCalledTimes(compacts ? 1 : 0);
		expect(stream).toHaveBeenCalledWith(expect.objectContaining({ messages: compacts ? projected : history }));
		expect(events.some((event) => event.type === 'history_compacted')).toBe(compacts);
	} finally {
		find.mockRestore();
	}
});
