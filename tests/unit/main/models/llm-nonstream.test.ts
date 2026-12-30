import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';
import type { LlmEvent, LlmRequest } from '../../../../src/main/models/adapters/llm/llm_types';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/openai',
			plugin: { id: 'openai', name: 'OpenAI' },
			manifest: {
				providerId: 'openai',
				providerName: 'OpenAI',
				models: [
					{
						id: 'gpt-5.4',
						name: 'GPT-5.4',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://api.openai.com/v1',
						location: 'remote',
						metadata: { protocol: 'responses', promptAttachments: [] },
					},
				],
			},
		},
		{
			directory: '/plugins/anthropic',
			plugin: { id: 'anthropic', name: 'Anthropic' },
			manifest: {
				providerId: 'anthropic',
				providerName: 'Anthropic',
				models: [
					{
						id: 'claude-sonnet-4-6',
						name: 'Claude Sonnet 4.6',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://api.anthropic.com',
						location: 'remote',
						metadata: { protocol: 'messages', promptAttachments: [] },
					},
				],
			},
		},
		{
			directory: '/plugins/openrouter',
			plugin: { id: 'openrouter', name: 'OpenRouter' },
			manifest: {
				providerId: 'openrouter',
				providerName: 'OpenRouter',
				models: [
					{
						id: 'openrouter/auto',
						name: 'Auto Router',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://openrouter.ai/api/v1',
						location: 'remote',
						metadata: {
							protocol: 'chat-completions',
							costUsdPath: 'usage.cost',
							promptAttachments: [],
						},
					},
				],
			},
		},
	],
}));

const request = (
	providerId: string,
	content: LlmRequest['messages'][number]['content'] = 'hello',
	model = 'model'
): LlmRequest => ({
	provider: { id: providerId, apiKey: 'key' },
	model,
	messages: [{ role: 'user', content }],
	tools: [
		{
			id: 'lookup',
			name: 'lookup',
			description: 'Lookup data',
			schema: { type: 'object' },
			inputExamples: [{ id: 'item-1' }],
			risk: 'low',
			effect: 'read',
			timeoutMs: 1_000,
			maxOutputBytes: 1_000,
			parseInput: (value) => value as Record<string, unknown>,
			run: () => undefined,
		},
	],
	maxTokens: 100,
	streaming: false,
});

const chunks = (...events: unknown[]) => (async function* () { yield* events; })();
const messages = (...events: unknown[]) => Object.assign(chunks(...events), { done: async () => undefined });

describe('LlmModel non-streaming transport', () => {
	it('hands a streamed OpenAI Responses reply on as a whole and preserves response items', async () => {
		const call = { type: 'function_call', id: 'item-1', call_id: 'call-1', name: 'lookup', arguments: '{"id":1}' };
		const create = jest.fn().mockResolvedValue(chunks(
			{ type: 'response.created', response: { id: 'response-1' } },
			{ type: 'response.output_text.delta', output_index: 0, delta: 'do' },
			{ type: 'response.output_text.delta', output_index: 0, delta: 'ne' },
			{
				type: 'response.output_item.done',
				output_index: 1,
				item: { type: 'reasoning', id: 'reasoning-1', summary: [], encrypted_content: 'sealed' },
			},
			{ type: 'response.output_item.added', output_index: 2, item: { ...call, arguments: '' } },
			{ type: 'response.function_call_arguments.delta', output_index: 2, item_id: 'item-1', delta: '{"id":' },
			{ type: 'response.function_call_arguments.delta', output_index: 2, item_id: 'item-1', delta: '1}' },
			{ type: 'response.output_item.done', output_index: 2, item: call },
			{
				type: 'response.completed',
				response: { id: 'response-1', output: [call], usage: { input_tokens: 3, output_tokens: 2 } },
			}
		));
		const model = new LlmModel({
			chatClientFactory: () => ({ responses: { create } }) as never,
		});
		const events: LlmEvent[] = [];
		for await (const event of model.stream(
			request(
				'openai',
				[
					{ type: 'image', mimeType: 'image/png', base64: 'aW1hZ2U=' },
					{
						type: 'document',
						name: 'brief.pdf',
						mimeType: 'application/pdf',
						base64: 'cGRm',
					},
				],
				'gpt-5.4'
			)
		))
			events.push(event);

		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({
				stream: true,
				model: 'gpt-5.4',
				input: [
					{
						role: 'user',
						content: [
							{
								type: 'input_image',
								image_url: 'data:image/png;base64,aW1hZ2U=',
								detail: 'auto',
							},
							{
								type: 'input_file',
								filename: 'brief.pdf',
								file_data: 'data:application/pdf;base64,cGRm',
							},
						],
					},
				],
			}),
			expect.objectContaining({ signal: undefined })
		);
		expect(events).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ type: 'model_call_delta', delta: 'done' }),
				expect.objectContaining({ type: 'model_provider_item', provider: 'openai' }),
				{ type: 'model_tool_call_start', id: 'call-1', name: 'lookup' },
				{ type: 'model_tool_call_args_delta', id: 'call-1', jsonDelta: '{"id":1}' },
				expect.objectContaining({
					type: 'model_call_end',
					stopReason: 'tool_calls',
					usage: { inputTokens: 3, outputTokens: 2 },
				}),
			])
		);
	});

	it('hands a streamed Anthropic reply on as a whole with its tool blocks', async () => {
		const create = jest.fn().mockReturnValue(messages(
			{
				type: 'message_start',
				message: { usage: { input_tokens: 4, cache_creation_input_tokens: 6, cache_read_input_tokens: 10, output_tokens: 1 } },
			},
			{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
			{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'check' } },
			{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'ing' } },
			{ type: 'content_block_stop', index: 0 },
			{ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'tool-1', name: 'lookup', input: {} } },
			{ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"id":' } },
			{ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '1}' } },
			{ type: 'content_block_stop', index: 1 },
			{ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 3 } },
			{ type: 'message_stop' }
		));
		const model = new LlmModel({
			messagesClientFactory: () => ({ messages: { stream: create } }) as never,
		});
		const events: LlmEvent[] = [];
		for await (const event of model.stream(
			request(
				'anthropic',
				[
					{ type: 'image', mimeType: 'image/jpeg', base64: 'aW1hZ2U=' },
					{
						type: 'document',
						name: 'brief.pdf',
						mimeType: 'application/pdf',
						base64: 'cGRm',
					},
				],
				'claude-sonnet-4-6'
			)
		))
			events.push(event);

		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({
				cache_control: { type: 'ephemeral' },
				model: 'claude-sonnet-4-6',
				tools: [
					expect.objectContaining({
						name: 'lookup',
						input_examples: [{ id: 'item-1' }],
					}),
				],
				messages: [
					{
						role: 'user',
						content: [
							{
								type: 'image',
								source: {
									type: 'base64',
									media_type: 'image/jpeg',
									data: 'aW1hZ2U=',
								},
							},
							{
								type: 'document',
								source: {
									type: 'base64',
									media_type: 'application/pdf',
									data: 'cGRm',
								},
							},
						],
					},
				],
			}),
			expect.objectContaining({ signal: undefined })
		);
		expect(events).toEqual(
			expect.arrayContaining([
				{ type: 'model_call_delta', delta: 'checking' },
				{ type: 'model_tool_call_start', id: 'tool-1', name: 'lookup' },
				{ type: 'model_tool_call_args_delta', id: 'tool-1', jsonDelta: '{"id":1}' },
				expect.objectContaining({
					type: 'model_call_end',
					stopReason: 'tool_use',
					usage: { inputTokens: 20, outputTokens: 3, cachedTokens: 10, cacheWriteTokens: 6 },
				}),
			])
		);
	});

	it('hands a streamed OpenAI-compatible chat reply on as a whole', async () => {
		const create = jest.fn().mockResolvedValue(chunks(
			{ choices: [{ delta: { content: 'check' } }] },
			{ choices: [{ delta: { content: 'ing' } }] },
			{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'tool-1', function: { name: 'lookup', arguments: '{"id":' } }] } }] },
			{ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '1}' } }] }, finish_reason: 'tool_calls' }] },
			{ choices: [], usage: { prompt_tokens: 5, completion_tokens: 4 } }
		));
		const model = new LlmModel({
			chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
		});
		const events: LlmEvent[] = [];
		for await (const event of model.stream(
			request('compatible', [{ type: 'image', mimeType: 'image/webp', base64: 'aW1hZ2U=' }])
		))
			events.push(event);

		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({
				stream: true,
				stream_options: { include_usage: true },
				model: 'model',
				messages: [
					{
						role: 'user',
						content: [
							{
								type: 'image_url',
								image_url: { url: 'data:image/webp;base64,aW1hZ2U=' },
							},
						],
					},
				],
			}),
			expect.objectContaining({ signal: undefined })
		);
		expect(events).toEqual(
			expect.arrayContaining([
				{ type: 'model_call_delta', delta: 'checking' },
				{ type: 'model_tool_call_start', id: 'tool-1', name: 'lookup' },
				{ type: 'model_tool_call_args_delta', id: 'tool-1', jsonDelta: '{"id":1}' },
				expect.objectContaining({
					type: 'model_call_end',
					stopReason: 'tool_calls',
					usage: { inputTokens: 5, outputTokens: 4 },
				}),
			])
		);
	});

	it('retains the cost reported by an OpenRouter model', async () => {
		const create = jest.fn().mockResolvedValue(chunks(
			{ choices: [{ delta: { content: 'reply' }, finish_reason: 'stop' }] },
			{ choices: [], usage: { prompt_tokens: 4, completion_tokens: 2, cost: 0.00012 } }
		));
		const model = new LlmModel({
			chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
		});
		const events: LlmEvent[] = [];
		for await (const event of model.stream(request('openrouter', 'hello', 'openrouter/auto')))
			events.push(event);
		expect(events).toContainEqual(expect.objectContaining({
			type: 'model_call_end',
			usage: expect.objectContaining({ costMicros: 120, currency: 'USD', reportedBy: 'provider' }),
		}));
	});

	it('uses custom OpenAI chat completions with the configured base URL', async () => {
		const create = jest.fn().mockResolvedValue(chunks(
			{ choices: [{ delta: { content: 'custom reply' }, finish_reason: 'stop' }] },
			{ choices: [], usage: { prompt_tokens: 4, completion_tokens: 2 } }
		));
		const factory = jest.fn(() => ({ chat: { completions: { create } } }) as never);
		const model = new LlmModel({ chatClientFactory: factory });
		const events: LlmEvent[] = [];
		for await (const event of model.stream({
			...request('custom'),
			provider: { id: 'custom', apiKey: 'custom-key', baseURL: 'https://models.example/custom/v1' },
		})) events.push(event);

		expect(factory).toHaveBeenCalledWith({
			apiKey: 'custom-key',
			baseURL: 'https://models.example/custom/v1',
		});
		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({ model: 'model', stream: true }),
			expect.objectContaining({ signal: undefined })
		);
		expect(events).toEqual(expect.arrayContaining([
			{ type: 'model_call_delta', delta: 'custom reply' },
			expect.objectContaining({
				type: 'model_call_end',
				usage: { inputTokens: 4, outputTokens: 2 },
			}),
		]));
	});

	it('rejects generic chat PDF blocks before a network request for a whole reply', async () => {
		const create = jest.fn();
		const model = new LlmModel({
			chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
		});
		const content = [
			{
				type: 'document',
				name: 'brief.pdf',
				mimeType: 'application/pdf',
				base64: 'cGRm',
			},
		];

		await expect(async () => {
			for await (const _event of model.stream(request('compatible', content))) {
				// Consume the provider stream.
			}
		}).rejects.toThrow('brief.pdf: this chat adapter does not support document attachments.');
		expect(create).not.toHaveBeenCalled();
	});
});
