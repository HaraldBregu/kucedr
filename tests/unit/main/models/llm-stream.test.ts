import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-llm-stream-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

const model = (id: string, protocol: string, metadata: object = {}) => ({
	id,
	name: id,
	type: 'large-language-model',
	authentication: 'api-key',
	url: 'https://api.example.com/v1',
	location: 'remote',
	metadata: { protocol, promptAttachments: [], inputs: {}, documentationUrl: 'https://example.com', ...metadata },
});
jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/example',
			plugin: { id: 'example', name: 'Example' },
			manifest: {
				providerId: 'example',
				providerName: 'Example',
				models: [
					model('claude', 'messages'),
					model('gpt', 'responses'),
					model('chat', 'chat-completions', { pricing: { input: 1, output: 10, cachedInput: 0.1, date: '2026-01-01', url: 'https://example.com' } }),
					model('leaky', 'chat-completions', { dsml: true }),
					model(
						'deepseek of the Kucedr account',
						'chat-completions',
						jest.requireActual<{ metadata: object }>('../../../../resources/plugins/kucedr/models/deepseek-v4.1-flash-1214/manifest.json').metadata
					),
				],
			},
		},
	],
}));

import { isTransientModelError } from '../../../../src/main/agent/runner/run_is_transient_model_error';
import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';
import type { LlmEvent, LlmRequest } from '../../../../src/main/models/adapters/llm/llm_types';
import { streamText } from '../../../../src/main/models/text/stream';
import { setProvider } from '../../../../src/main/settings_store';

const fetchMock = jest.spyOn(globalThis, 'fetch');
const sse = (events: unknown[], named = false): Response =>
	new Response(
		events
			.map((event) =>
				typeof event === 'string'
					? `data: ${event}\n\n`
					: `${named ? `event: ${(event as { type: string }).type}\n` : ''}data: ${JSON.stringify(event)}\n\n`
			)
			.join(''),
		{ headers: { 'content-type': 'text/event-stream' } }
	);
const refuse = (status: number, message: string): void => {
	fetchMock.mockImplementation(async () => Response.json({ error: { type: 'error', message } }, { status }));
};
const encode = (event: object): Uint8Array =>
	new TextEncoder().encode(`${'type' in event ? `event: ${event.type}\n` : ''}data: ${JSON.stringify(event)}\n\n`);
const served = (start: (stream: ReadableStreamDefaultController) => void, signal?: AbortSignal | null): Response =>
	new Response(
		new ReadableStream({
			start(stream) {
				signal?.addEventListener('abort', () => stream.error(new DOMException('Aborted', 'AbortError')));
				start(stream);
			},
		}),
		{ headers: { 'content-type': 'text/event-stream' } }
	);
const opening: Record<string, object[]> = {
	claude: [{ type: 'message_start', message: { id: 'msg', role: 'assistant', content: [], usage: { input_tokens: 1, output_tokens: 1 } } }],
	gpt: [{ type: 'response.created', response: { id: 'resp' } }],
	chat: [{ choices: [{ delta: { role: 'assistant', content: '' } }] }],
};
const half: Record<string, object[]> = {
	claude: [
		{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
		{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Half' } },
	],
	gpt: [{ type: 'response.output_text.delta', output_index: 0, delta: 'Half' }],
	chat: [{ choices: [{ delta: { content: 'Half' } }] }],
};
const closing: Record<string, object[]> = {
	claude: [
		{ type: 'content_block_stop', index: 0 },
		{ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } },
		{ type: 'message_stop' },
	],
	gpt: [{ type: 'response.completed', response: { id: 'resp', output: [] } }],
	chat: [{ choices: [{ delta: {}, finish_reason: 'stop' }] }],
};
const lookup = { id: 'lookup', description: 'Look up', schema: { type: 'object', properties: {} } };
const run = async (id: string, extra: Partial<LlmRequest> = {}, events: LlmEvent[] = []): Promise<LlmEvent[]> => {
	for await (const event of new LlmModel().stream({
		provider: { id: 'example', name: 'Example', apiKey: 'example-key' },
		model: id,
		systemPrompt: 'Be brief.',
		messages: [{ role: 'user', content: 'Hello' }],
		tools: [lookup],
		...extra,
	} as LlmRequest))
		events.push(event);
	return events;
};
const end = (events: LlmEvent[]) => events.at(-1) as Extract<LlmEvent, { type: 'model_call_end' }>;
const text = (events: LlmEvent[]): string =>
	events.map((event) => (event.type === 'model_call_delta' ? event.delta : '')).join('');
const calls = (events: LlmEvent[]): Record<string, { name: string; args: string; ended: boolean }> => {
	const found: Record<string, { name: string; args: string; ended: boolean }> = {};
	for (const event of events) {
		if (event.type === 'model_tool_call_start') found[event.id] = { name: event.name, args: '', ended: false };
		if (event.type === 'model_tool_call_args_delta') found[event.id].args += event.jsonDelta;
		if (event.type === 'model_tool_call_end') found[event.id].ended = true;
	}
	return found;
};
const body = (): Record<string, unknown> => JSON.parse(String(fetchMock.mock.calls[0][1]?.body));

beforeEach(() => fetchMock.mockReset());
afterAll(() => {
	fetchMock.mockRestore();
	rmSync(data, { recursive: true, force: true });
});

describe('the Messages protocol', () => {
	const started = {
		type: 'message_start',
		message: {
			id: 'msg',
			type: 'message',
			role: 'assistant',
			model: 'claude',
			content: [],
			stop_reason: null,
			stop_sequence: null,
			usage: { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 300, output_tokens: 1 },
		},
	};
	const reply = [
		started,
		{ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } },
		{ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Let me ' } },
		{ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'see.' } },
		{ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'signed' } },
		{ type: 'content_block_stop', index: 0 },
		{ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '', citations: null } },
		{ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Hi ' } },
		{ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'there' } },
		{ type: 'content_block_stop', index: 1 },
		{ type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'one', name: 'lookup', input: {} } },
		{ type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '{"q":' } },
		{ type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '"x"}' } },
		{ type: 'content_block_stop', index: 2 },
		{ type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 42 } },
		{ type: 'message_stop' },
	];

	it('streams text, signed thinking and tool calls, and counts cached input', async () => {
		fetchMock.mockImplementation(async () => sse(reply, true));

		const events = await run('claude');

		expect(text(events)).toBe('Hi there');
		expect(calls(events)).toEqual({ one: { name: 'lookup', args: '{"q":"x"}', ended: true } });
		expect(events).toContainEqual({
			type: 'model_provider_item',
			provider: 'anthropic',
			item: { type: 'thinking', thinking: 'Let me see.', signature: 'signed' },
		});
		expect(end(events)).toEqual(
			expect.objectContaining({
				stopReason: 'tool_use',
				usage: expect.objectContaining({ inputTokens: 330, outputTokens: 42, cachedTokens: 300, cacheWriteTokens: 20 }),
			})
		);
	});

	it('sends the key of the provider only as its own header', async () => {
		fetchMock.mockImplementation(async () => sse(reply, true));

		await run('claude', { maxTokens: 500 });

		const [url, init] = fetchMock.mock.calls[0];
		const headers = new Headers(init?.headers);
		expect(String(url)).toBe('https://api.example.com/v1/v1/messages');
		expect(headers.get('x-api-key')).toBe('example-key');
		expect(headers.get('authorization')).toBeNull();
		expect(body()).toEqual(
			expect.objectContaining({
				model: 'claude',
				system: 'Be brief.',
				max_tokens: 500,
				messages: [{ role: 'user', content: 'Hello' }],
				tools: [expect.objectContaining({ name: 'lookup' })],
			})
		);
	});

	it('fails the reply on an error in the middle and shows what came before', async () => {
		fetchMock.mockImplementation(async () =>
			sse([...reply.slice(0, 9), { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }], true)
		);
		const seen: LlmEvent[] = [];

		await expect(run('claude', {}, seen)).rejects.toThrow('Overloaded');

		expect(text(seen)).toBe('Hi there');
		expect(seen.some((event) => event.type === 'model_call_end')).toBe(false);
	});
});

describe('the Responses protocol', () => {
	const usage = {
		input_tokens: 100,
		output_tokens: 20,
		total_tokens: 120,
		input_tokens_details: { cached_tokens: 60 },
		output_tokens_details: { reasoning_tokens: 5 },
	};
	const call = (id: string, name: string, args: string) => ({ type: 'function_call', id: `item-${id}`, call_id: id, name, arguments: args });

	it('streams text and several tool calls, each with its own arguments', async () => {
		fetchMock.mockImplementation(async () =>
			sse([
				{ type: 'response.created', response: { id: 'resp' } },
				{ type: 'response.output_item.done', output_index: 0, item: { type: 'reasoning', id: 'r', summary: [], encrypted_content: 'sealed' } },
				{ type: 'response.output_text.delta', output_index: 1, delta: 'Looking' },
				{ type: 'response.output_item.added', output_index: 2, item: call('one', 'lookup', '') },
				{ type: 'response.output_item.added', output_index: 3, item: call('two', 'lookup', '') },
				{ type: 'response.function_call_arguments.delta', output_index: 3, item_id: 'item-two', delta: '{"q":2}' },
				{ type: 'response.function_call_arguments.delta', output_index: 2, item_id: 'item-one', delta: '{"q":' },
				{ type: 'response.function_call_arguments.delta', output_index: 2, item_id: 'item-one', delta: '1}' },
				{ type: 'response.function_call_arguments.done', output_index: 2, item_id: 'item-one', arguments: '{"q":1}' },
				{ type: 'response.output_item.done', output_index: 2, item: call('one', 'lookup', '{"q":1}') },
				{ type: 'response.output_item.done', output_index: 3, item: call('two', 'lookup', '{"q":2}') },
				{ type: 'response.output_item.done', output_index: 4, item: call('three', 'lookup', '{"q":3}') },
				{ type: 'response.completed', response: { id: 'resp', output: [call('one', 'lookup', '{"q":1}')], usage } },
			])
		);

		const events = await run('gpt');

		expect(text(events)).toBe('Looking');
		expect(calls(events)).toEqual({
			one: { name: 'lookup', args: '{"q":1}', ended: true },
			two: { name: 'lookup', args: '{"q":2}', ended: true },
			three: { name: 'lookup', args: '{"q":3}', ended: true },
		});
		expect(events.filter((event) => event.type === 'model_tool_call_end')).toHaveLength(3);
		expect(events).toContainEqual(expect.objectContaining({ type: 'model_provider_item', provider: 'openai' }));
		expect(end(events)).toEqual(
			expect.objectContaining({
				stopReason: 'tool_calls',
				usage: expect.objectContaining({ inputTokens: 100, outputTokens: 20, cachedTokens: 60, reasoningTokens: 5 }),
			})
		);
		expect(body()).toEqual(expect.objectContaining({ store: false, stream: true, instructions: 'Be brief.' }));
		expect(body()).not.toHaveProperty('max_output_tokens');
	});

	it.each([
		['max_output_tokens', 'max_tokens'],
		['content_filter', 'incomplete'],
	])('tells that a reply stopped for %s', async (reason, stopReason) => {
		fetchMock.mockImplementation(async () =>
			sse([
				{ type: 'response.output_text.delta', output_index: 0, delta: 'Half' },
				{ type: 'response.incomplete', response: { id: 'resp', incomplete_details: { reason }, output: [], usage } },
			])
		);

		const events = await run('gpt');

		expect(text(events)).toBe('Half');
		expect(end(events)).toEqual(expect.objectContaining({ stopReason, usage: expect.objectContaining({ inputTokens: 100 }) }));
	});

	it.each([
		['a failed response', { type: 'response.failed', response: { error: { code: 'server_error', message: 'It broke' } } }],
		['an error event', { type: 'error', code: 'server_error', message: 'It broke' }],
	])('fails the reply on %s', async (_name, event) => {
		fetchMock.mockImplementation(async () =>
			sse([{ type: 'response.output_text.delta', output_index: 0, delta: 'Half' }, event])
		);

		await expect(run('gpt')).rejects.toThrow('It broke');
	});
});

describe('the Chat Completions protocol', () => {
	const chunk = (delta: object, finish: string | null = null) => ({ choices: [{ index: 0, delta, finish_reason: finish }] });

	it('keeps tool calls apart that come without a number', async () => {
		fetchMock.mockImplementation(async () =>
			sse([
				chunk({ content: 'Both: ' }),
				chunk({ tool_calls: [{ id: 'one', type: 'function', function: { name: 'lookup', arguments: '{"q":1}' } }] }),
				chunk({ tool_calls: [{ id: 'two', type: 'function', function: { name: 'lookup', arguments: '{"q":' } }] }),
				chunk({ tool_calls: [{ function: { arguments: '2}' } }] }, 'tool_calls'),
				'[DONE]',
			])
		);

		const events = await run('chat');

		expect(calls(events)).toEqual({
			one: { name: 'lookup', args: '{"q":1}', ended: true },
			two: { name: 'lookup', args: '{"q":2}', ended: true },
		});
		expect(end(events).stopReason).toBe('tool_calls');
	});

	it('charges the list price of the model with cached input at its own rate', async () => {
		fetchMock.mockImplementation(async () =>
			sse([
				chunk({ content: 'Hi' }, 'length'),
				{ choices: [], usage: { prompt_tokens: 1000, completion_tokens: 100, prompt_tokens_details: { cached_tokens: 400 } } },
				'[DONE]',
			])
		);

		const events = await run('chat');

		expect(end(events)).toEqual(
			expect.objectContaining({
				stopReason: 'max_tokens',
				usage: expect.objectContaining({ costMicros: 600 + 40 + 1000, currency: 'USD', reportedBy: 'computed' }),
			})
		);
		expect(body()).toEqual(expect.objectContaining({ stream_options: { include_usage: true }, tool_choice: 'auto' }));
		expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('authorization')).toBe('Bearer example-key');
	});

	it('hides a value from the provider and puts it back in the reply and in the tool call', async () => {
		fetchMock.mockImplementation(async () =>
			sse([
				chunk({ content: 'I will write to [EMA' }),
				chunk({ content: 'IL_1].' }),
				chunk({ tool_calls: [{ index: 0, id: 'one', function: { name: 'lookup', arguments: '{"to":"[EMAIL' } }] }),
				chunk({ tool_calls: [{ index: 0, function: { arguments: '_1]"}' } }] }, 'tool_calls'),
				'[DONE]',
			])
		);

		const events = await run('chat', { messages: [{ role: 'user', content: 'Write to anna@example.com' }] });

		expect(String(fetchMock.mock.calls[0][1]?.body)).not.toContain('anna@example.com');
		expect(text(events)).toBe('I will write to anna@example.com.');
		expect(calls(events).one.args).toBe('{"to":"anna@example.com"}');
		expect(events).toContainEqual({ type: 'model_tool_call_end', id: 'one', masked: '{"to":"[EMAIL_1]"}' });
	});

	it.each(['leaky', 'deepseek of the Kucedr account'])('turns tool calls the model %s wrote into its text into calls', async (id) => {
		const written =
			'<｜DSML｜function_calls>\n<｜DSML｜invoke name="lookup">\n' +
			'<｜DSML｜parameter name="q" string="true">cats</｜DSML｜parameter>\n' +
			'<｜DSML｜parameter name="limit" string="false">3</｜DSML｜parameter>\n' +
			'</｜DSML｜invoke>\n</｜DSML｜function_calls>';
		const chunks = `Let me look.${written}`.match(/[\s\S]{1,7}/g) as string[];
		fetchMock.mockImplementation(async () => sse([...chunks.map((content) => chunk({ content })), chunk({}, 'stop'), '[DONE]']));

		const events = await run(id);

		expect(text(events)).toBe('Let me look.');
		expect(Object.values(calls(events))).toEqual([{ name: 'lookup', args: '{"q":"cats","limit":3}', ended: true }]);
		expect(end(events).stopReason).toBe('tool_calls');
	});

	it('shows text that only looks like the start of a tool call', async () => {
		fetchMock.mockImplementation(async () =>
			sse([chunk({ content: 'a <' }), chunk({ content: '｜DSML' }), chunk({ content: '｜ b' }, 'stop'), '[DONE]'])
		);

		const events = await run('leaky');

		expect(text(events)).toBe('a <｜DSML｜ b');
		expect(end(events).stopReason).toBe('end_turn');
	});
});

it.each(['claude', 'gpt', 'chat'])('names what a refused request to %s means', async (id) => {
	refuse(401, 'invalid key');
	await expect(run(id)).rejects.toMatchObject({ name: 'LlmProviderAuthError' });
	refuse(400, 'prompt is too long: 300000 tokens > 200000 maximum');
	await expect(run(id)).rejects.toMatchObject({ name: 'LlmContextOverflowError' });
	refuse(429, 'You exceeded your quota of tokens');
	await expect(run(id)).rejects.toMatchObject({ status: 429 });
	refuse(404, `The model ${id} does not exist`);
	await expect(run(id)).rejects.toThrow(/choose another/i);
	refuse(500, 'maximum context service exceeded');
	await expect(run(id)).rejects.toMatchObject({ status: 500 });
	expect(fetchMock).toHaveBeenCalledTimes(5);
});

it.each(['claude', 'gpt', 'chat'])('lets %s be asked again when the connection breaks, and shows what came before', async (id) => {
	const chunks = [...opening[id], ...half[id]];
	fetchMock.mockImplementation(async () => {
		const stream = new ReadableStream({
			pull(controller) {
				const chunk = chunks.shift();
				if (chunk) controller.enqueue(encode(chunk));
				else controller.error(new TypeError('terminated'));
			},
		});
		return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
	});
	const seen: LlmEvent[] = [];

	const failure = await run(id, {}, seen).catch((error: Error) => error);

	expect(failure).toMatchObject({ code: 'ECONNRESET', message: expect.stringContaining('ended before the reply was complete') });
	expect(isTransientModelError(failure)).toBe(true);
	expect(text(seen)).toBe('Half');
	expect(seen.some((item) => item.type === 'model_call_end')).toBe(false);
});

it.each(['claude', 'gpt', 'chat'])('lets %s be asked again when it closes before the first word', async (id) => {
	fetchMock.mockImplementation(async () => sse(opening[id], true));

	const failure = await run(id).catch((error: Error) => error);

	expect(failure).toMatchObject({ message: expect.stringContaining('ended before the reply was complete') });
	expect(isTransientModelError(failure)).toBe(true);
});

it.each(['claude', 'gpt', 'chat'])('tells that a reply of %s was cut when it closes in the middle, and hands on no half of a whole one', async (id) => {
	fetchMock.mockImplementation(async () => sse([...opening[id], ...half[id]], true));

	const events = await run(id);
	expect(text(events)).toBe('Half');
	expect(end(events).stopReason).toBe('cut');

	const seen: LlmEvent[] = [];
	const failure = await run(id, { streaming: false }, seen).catch((error: Error) => error);
	expect(isTransientModelError(failure)).toBe(true);
	expect(seen.map((event) => event.type)).toEqual(['model_call_start']);
});

it.each(['claude', 'gpt', 'chat'])('takes a reply of %s the user stopped for ended, not for cut, and hands on nothing of a whole one', async (id) => {
	let stop = new AbortController();
	fetchMock.mockImplementation(async (_url, init) =>
		served((stream) => [...opening[id], ...half[id]].forEach((event) => stream.enqueue(encode(event))), init?.signal)
	);

	const events: LlmEvent[] = [];
	const request = { model: id, provider: { id: 'example', apiKey: 'example-key' }, messages: [{ role: 'user', content: 'Hello' }] };
	for await (const event of new LlmModel().stream({ ...request, signal: stop.signal } as LlmRequest)) {
		events.push(event);
		if (event.type === 'model_call_delta') stop.abort();
	}
	expect(text(events)).toBe('Half');
	expect(end(events).stopReason).toBe('end_turn');

	stop = new AbortController();
	const seen: LlmEvent[] = [];
	let pieces = 0;
	const alive = (): void => {
		pieces += 1;
		if (pieces === opening[id].length + half[id].length) stop.abort();
	};
	await expect(run(id, { streaming: false, signal: stop.signal, alive }, seen)).rejects.toMatchObject({ name: 'AbortError' });
	expect(seen.map((event) => event.type)).toEqual(['model_call_start']);
});

it('takes the count of tokens that follows a chat reply for its end when no reason was sent', async () => {
	fetchMock.mockImplementation(async () => sse([...half.chat, { choices: [], usage: { prompt_tokens: 3, completion_tokens: 1 } }, '[DONE]']));

	expect(end(await run('chat'))).toMatchObject({ stopReason: 'end_turn', usage: { inputTokens: 3, outputTokens: 1 } });
});

it('says that a text written on request was cut, after the part that came', async () => {
	setProvider({ id: 'example', name: 'Example', apiKey: 'example-key', baseUrl: 'https://api.example.com/v1' });
	const deltas: string[] = [];
	const write = (): Promise<{ stopReason?: string }> =>
		streamText({ prompt: 'Hello', providerId: 'example', modelId: 'chat' }, new AbortController().signal, (delta) => deltas.push(delta));

	fetchMock.mockImplementation(async () => sse(half.chat));
	await expect(write()).rejects.toThrow('ended before the reply was complete');
	fetchMock.mockImplementation(async () => sse([...half.chat, ...closing.chat, '[DONE]']));
	await expect(write()).resolves.toEqual({ stopReason: 'end_turn' });

	expect(deltas).toEqual(['Half', 'Half']);
});

it.each([
	[502, 'Upstream failed', { status: 502, message: expect.stringContaining('Upstream failed') }, true],
	[429, 'Slow down', { status: 429, message: expect.stringContaining('Slow down') }, true],
	[401, 'Key revoked', { name: 'LlmProviderAuthError' }, false],
	[400, 'maximum context length is 1000 tokens', { name: 'LlmContextOverflowError' }, false],
	['server_error', 'It broke', { code: 'server_error', status: undefined }, true],
])('reads the status %s of the provider from an error inside a 200 answer', async (code, message, failure, again) => {
	fetchMock.mockImplementation(async () => sse([{ error: { code, message } }]));

	const thrown = await run('chat').catch((error: Error) => error);

	expect(thrown).toMatchObject(failure);
	expect(isTransientModelError(thrown)).toBe(again);
});

it.each(['claude', 'gpt', 'chat'])('takes no refusal of %s for want of credit or for a big picture for a chat that is too long', async (id) => {
	refuse(402, 'This request requires more credits: it exceeds what you can afford, or fewer max_tokens');
	await expect(run(id)).rejects.toMatchObject({ status: 402, message: expect.stringContaining('more credits') });
	refuse(400, 'messages.0.content.1.image.source.base64: image exceeds 5 MB maximum: 6000000 bytes');
	await expect(run(id)).rejects.toMatchObject({ status: 400, message: expect.stringContaining('image exceeds 5 MB') });
});

it.each(['claude', 'gpt', 'chat'])('sends nothing to %s without a key', async (id) => {
	await expect(run(id, { provider: { id: 'example', name: 'Example', apiKey: '' } })).rejects.toMatchObject({
		name: 'LlmProviderAuthError',
	});
	expect(fetchMock).not.toHaveBeenCalled();
});

it.each(['claude', 'gpt'])('gives up on %s when no first word comes in time', async (id) => {
	jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
	try {
		fetchMock.mockImplementation(async (_url, init) => {
			const stream = new ReadableStream({
				start(controller) {
					init?.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError')));
				},
			});
			return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
		});
		const failed = expect(run(id)).rejects.toThrow(/timed out/i);
		await jest.advanceTimersByTimeAsync(60_000);
		await failed;
	} finally {
		jest.useRealTimers();
	}
});

it.each([
	['claude', { type: 'message_delta', delta: { stop_reason: null }, usage: { output_tokens: 2 } }],
	['gpt', { type: 'response.reasoning_summary_text.delta', output_index: 0, delta: 'Hm' }],
	['chat', { choices: [{ delta: { reasoning_content: 'Hm' } }] }],
])('waits as long as a whole reply of %s takes and tells of every piece of it', async (id, thought) => {
	jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
	try {
		const minutes = (count: number): Promise<void> => jest.advanceTimersByTimeAsync(count * 60_000);
		let stream: ReadableStreamDefaultController | undefined;
		fetchMock.mockImplementation(
			(_url, init) =>
				new Promise((resolve, reject) => {
					init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
					setTimeout(() => resolve(served((controller) => (stream = controller), init?.signal)), 5 * 60_000);
				})
		);
		const send = async (...events: object[]): Promise<void> => {
			for (const event of events) stream?.enqueue(encode(event));
			await minutes(6);
		};
		const alive = jest.fn();
		const seen: LlmEvent[] = [];
		const reply = run(id, { streaming: false, alive }, seen);
		await minutes(5);
		await send(...opening[id], thought);
		const before = alive.mock.calls.length;
		expect(before).toBe(opening[id].length + 1);
		await send(...half[id]);
		expect(alive.mock.calls.length).toBe(before + half[id].length);
		expect(seen.map((event) => event.type)).toEqual(['model_call_start']);
		for (const event of closing[id]) stream?.enqueue(encode(event));
		stream?.close();

		expect(text(await reply)).toBe('Half');
		expect(end(seen).stopReason).toBe('end_turn');
	} finally {
		jest.useRealTimers();
	}
});

it('collects a whole reply', async () => {
	fetchMock.mockImplementation(async () =>
		sse([
			{ choices: [{ delta: { content: 'Hi ' } }] },
			{ choices: [{ delta: { content: 'there', tool_calls: [{ index: 0, id: 'one', function: { name: 'lookup', arguments: '{"q":1}' } }] } }] },
			{ choices: [{ delta: { tool_calls: [{ index: 1, id: 'two', function: { name: 'lookup', arguments: '{"q":' } }] }, finish_reason: 'length' }] },
			'[DONE]',
		])
	);

	const reply = await new LlmModel().generate({
		provider: { id: 'example', apiKey: 'example-key' },
		model: 'chat',
		messages: [{ role: 'user', content: 'Hello' }],
	} as LlmRequest);

	expect(reply).toEqual(
		expect.objectContaining({
			content: 'Hi there',
			stopReason: 'max_tokens',
			toolCalls: [
				{ id: 'one', name: 'lookup', args: { q: 1 } },
				{ id: 'two', name: 'lookup', args: { __unparsed: '{"q":' } },
			],
		})
	);
});
