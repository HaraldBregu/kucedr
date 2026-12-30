import * as catalog from '../../../../../src/main/models';
import { LlmContextOverflowError } from '../../../../../src/main/models/adapters/llm';
import { runModelTurn } from '../../../../../src/main/agent/runner/run_model_turn';
import type { ModelTurnStream } from '../../../../../src/main/agent/runner/run_model_turn';
import type { ResolvedProvider } from '../../../../../src/shared/provider_types';
import { ExecutionBudget } from '../../../../../src/main/agent/execution/budget';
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
		metadata: { contextWindow: 4096, defaultOutputTokens: 8192 },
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

describe('what a call may spend', () => {
	const provider = { id: 'test', apiKey: '' } as ResolvedProvider;
	const answer = async function* () {
		yield { type: 'model_call_end' as const, model: 'model', usage: { inputTokens: 100, outputTokens: 10 } };
	};
	const turn = (
		stream: ModelTurnStream['stream'],
		{ budget, compact, signal = new AbortController().signal, limiter }: { budget?: ExecutionBudget; compact?: Parameters<typeof runModelTurn>[15]; signal?: AbortSignal; limiter?: KeyedLimiter } = {}
	) =>
		runModelTurn({ task: 'chat', message: 'hello' }, provider, 'model', 'system', [{ role: 'user', content: 'hello' }], [], signal, {}, { stream }, '', [], true, limiter, undefined, budget, compact);
	const play = async (events: ReturnType<typeof runModelTurn>) => {
		const types: string[] = [];
		let next = await events.next();
		for (; !next.done; next = await events.next()) types.push(next.value.type);
		return { types, turn: next.value };
	};

	const limits = (stream: jest.Mock): unknown[] => stream.mock.calls.map(([request]) => request.maxTokens);

	it('sends no limit for the answer when the model declares none, but for what the ceiling of the run leaves', async () => {
		const stream = jest.fn(answer);
		await play(turn(stream));
		await play(turn(stream, { budget: new ExecutionBudget({}) }));
		await play(turn(stream, { budget: new ExecutionBudget({ tokens: 1_000_000 }) }));
		const [open, free, bounded] = limits(stream);
		expect([open, free]).toEqual([undefined, undefined]);
		expect(bounded).toBeGreaterThan(990_000);
		expect(bounded).toBeLessThan(1_000_000);
	});

	it('goes again without a limit when the provider refuses the one it was sent, and gives no retry up for it', async () => {
		const budget = new ExecutionBudget({ tokens: 1_000_000 });
		const stream = jest.fn<ReturnType<ModelTurnStream['stream']>, []>(answer).mockImplementationOnce(async function* () {
			throw Object.assign(new Error('max_tokens is too large'), { status: 400 });
			yield* [];
		});
		const { types } = await play(turn(stream, { budget }));
		expect(limits(stream)).toEqual([expect.any(Number), undefined]);
		expect(types).not.toContain('model_retry');
		expect(budget.usage).toEqual({ inputTokens: 100, outputTokens: 10 });
		expect(budget.estimatedTokens).toBe(0);
	});

	it('is at the ceiling of the run only when the reply used up what was left, not when the model stopped at its own maximum', async () => {
		const cut = (outputTokens?: number): ModelTurnStream['stream'] =>
			async function* (request) {
				yield { type: 'model_call_end' as const, model: 'model', stopReason: 'max_tokens', usage: { inputTokens: 1, outputTokens: outputTokens ?? request.maxTokens! } };
			};
		const own = new ExecutionBudget({ tokens: 1_000_000 });
		expect((await play(turn(cut(4_096), { budget: own }))).turn).not.toHaveProperty('budgetCapped');
		expect(own.exhausted).toBe(false);
		const spent = new ExecutionBudget({ tokens: 1_000_000 });
		expect((await play(turn(cut(), { budget: spent }))).turn).toHaveProperty('budgetCapped', true);
		expect(spent.exhausted).toBe(true);
	});

	it('is refused before it goes out when the run has no room for it', async () => {
		const stream = jest.fn(answer);
		await expect(play(turn(stream, { budget: new ExecutionBudget({ tokens: 5_000 }) }))).rejects.toThrow('budget exhausted');
		expect(stream).not.toHaveBeenCalled();
	});

	it('waits for a sibling to settle, without giving a retry up for it', async () => {
		const budget = new ExecutionBudget({ tokens: 12_000 });
		const settle = budget.reserveModel(5_000, 0);
		const stream = jest.fn(answer);
		const played = play(turn(stream, { budget, limiter: new KeyedLimiter(1) }));
		await new Promise((resolve) => setImmediate(resolve));
		expect(stream).not.toHaveBeenCalled();
		settle({ inputTokens: 100, outputTokens: 0 });
		const { types } = await played;
		expect(stream).toHaveBeenCalledTimes(1);
		expect(types).not.toContain('model_retry');
		expect(budget.usage).toEqual({ inputTokens: 200, outputTokens: 10 });
	});

	it('ends with the run while it waits', async () => {
		const budget = new ExecutionBudget({ tokens: 12_000 });
		budget.reserveModel(5_000, 0);
		const controller = new AbortController();
		const stream = jest.fn(answer);
		const played = play(turn(stream, { budget, signal: controller.signal }));
		await new Promise((resolve) => setImmediate(resolve));
		controller.abort(new Error('stopped'));
		await expect(played).rejects.toThrow('stopped');
		expect(stream).not.toHaveBeenCalled();
	});

	it('is not charged for a call the provider turned away, and is for one that broke off', async () => {
		for (const [status, charged] of [[429, 0], [500, 1]] as const) {
			const budget = new ExecutionBudget({});
			const stream = jest
				.fn<ReturnType<ModelTurnStream['stream']>, []>(answer)
				.mockImplementationOnce(async function* () {
					throw Object.assign(new Error('busy'), { status, headers: { 'retry-after': '0' } });
					yield* [];
				});
			const { types } = await play(turn(stream, { budget }));
			expect(types.filter((type) => type === 'model_retry')).toHaveLength(1);
			expect([budget.unreportedModelCalls, budget.estimatedTokens > 0]).toEqual([charged, charged === 1]);
			expect(budget.usage).toEqual({ inputTokens: 100, outputTokens: 10 });
		}
	});

	it('goes again with a shorter chat when the provider finds it too long, and fails when it cannot be shortened', async () => {
		const overflow = async function* () {
			throw new LlmContextOverflowError('too long');
			yield* [];
		};
		const messages = [{ role: 'summary' as const, content: 'Before' }, { role: 'user' as const, content: 'hello' }];
		const stream = jest.fn<ReturnType<ModelTurnStream['stream']>, [{ messages: unknown }]>(answer as never).mockImplementationOnce(overflow);
		const { types } = await play(turn(stream as never, { compact: async () => ({ summary: 'Before', userIndex: 0, messages }) }));
		expect(types).toContain('history_compacted');
		expect(stream.mock.calls.at(-1)?.[0].messages).toEqual(messages);

		const failing = jest.fn(overflow);
		await expect(play(turn(failing, { compact: async () => undefined }))).rejects.toThrow(LlmContextOverflowError);
		expect(failing).toHaveBeenCalledTimes(1);
	});
});
