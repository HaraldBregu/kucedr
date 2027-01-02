import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';
import {
	llmBuildMessages,
	llmToTranscriptEntry,
} from '../../../../src/main/models/adapters/llm/llm_shared';
import type { LlmEvent } from '../../../../src/main/models/adapters/llm/llm_types';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/anthropic',
			plugin: { id: 'anthropic', name: 'Anthropic' },
			manifest: {
				providerId: 'anthropic',
				providerName: 'Anthropic',
				models: [
					{
						id: 'claude-opus-5-5',
						name: 'Claude Opus 5.5',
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
						id: 'remote',
						name: 'Remote',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://openrouter.ai/api/v1',
						location: 'remote',
						discoveryOnly: true,
						metadata: {
							protocol: 'chat-completions',
							effort: {
								path: 'reasoning.effort',
								unset: ['reasoning.max_tokens', 'reasoning.enabled', 'reasoning_effort'],
								setWhenPresent: { provider: { require_parameters: true } },
							},
							promptAttachments: [],
						},
					},
				],
			},
		},
	],
}));

it('preserves signed Anthropic thinking when returning tool results', async () => {
	const thinking = { type: 'thinking', thinking: '', signature: 'signed' };
	const create = jest.fn().mockReturnValue(Object.assign((async function* () {
		yield { type: 'content_block_start', index: 0, content_block: { ...thinking, signature: '' } };
		yield { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'signed' } };
		yield { type: 'content_block_stop', index: 0 };
		yield { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'tool', name: 'lookup', input: {} } };
		yield { type: 'content_block_stop', index: 1 };
		yield { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 1 } };
		yield { type: 'message_stop' };
	})(), { done: async () => undefined }));
	const model = new LlmModel({ messagesClientFactory: () => ({ messages: { stream: create } }) as never });
	const events: LlmEvent[] = [];
	for await (const event of model.stream({
		provider: { id: 'anthropic', apiKey: 'key' },
		model: 'claude-opus-5-5',
		messages: [{ role: 'user', content: 'hello' }],
		maxTokens: 100,
		streaming: false,
	}))
		events.push(event);
	expect(events).toContainEqual({
		type: 'model_provider_item',
		provider: 'anthropic',
		item: thinking,
	});
	const history = llmToTranscriptEntry({
		role: 'assistant',
		content: [{ type: 'provider_item', provider: 'anthropic', item: thinking }],
		toolCalls: [{ id: 'tool', name: 'lookup', args: {}, result: { content: 'done' } }],
	});
	expect(llmBuildMessages(history)[0].content).toEqual([
		thinking,
		{ type: 'tool_use', id: 'tool', name: 'lookup', input: {} },
	]);
});

it('preserves GIF image data in compatibility chat requests', async () => {
	const create = jest.fn().mockResolvedValue((async function* () {
		yield { choices: [{ delta: { content: 'answer' }, finish_reason: 'stop' }] };
	})());
	const model = new LlmModel({
		chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
	});
	const events: LlmEvent[] = [];
	for await (const event of model.stream({
		provider: { id: 'compatible', apiKey: 'key' },
		model: 'model',
		messages: [
			{ role: 'user', content: [{ type: 'image', mimeType: 'image/gif', base64: 'R0lGODlh' }] },
		],
		maxTokens: 100,
		streaming: false,
	}))
		events.push(event);
	expect(create.mock.calls[0][0].messages[0].content).toEqual([
		{ type: 'image_url', image_url: { url: 'data:image/gif;base64,R0lGODlh' } },
	]);
});

it.each([true, false])('sends the selected OpenRouter effort with streaming=%s', async (streaming) => {
	const create = jest.fn().mockImplementation(async () => (async function* () {
		yield { choices: [{ delta: { content: 'answer' }, finish_reason: 'stop' }] };
	})());
	const model = new LlmModel({ chatClientFactory: () => ({ chat: { completions: { create } } }) as never });
	for await (const _event of model.stream({
		provider: { id: 'openrouter', apiKey: 'key', baseURL: 'https://openrouter.ai/api/v1' },
		model: 'example/model', effort: 'max', options: { reasoning: { max_tokens: 1024, exclude: true }, reasoning_effort: 'low', temperature: 0.5, provider: { order: ['Example'] } },
		messages: [{ role: 'user', content: 'hello' }], maxTokens: 4096, streaming,
	})) { /* consume stream */ }
	expect(create.mock.calls[0][0]).toEqual(expect.objectContaining({ reasoning: { effort: 'max', exclude: true }, temperature: 0.5, provider: { order: ['Example'], require_parameters: true } }));
	expect(create.mock.calls[0][0]).not.toHaveProperty('reasoning_effort');
});
