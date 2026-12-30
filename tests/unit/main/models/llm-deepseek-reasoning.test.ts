import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';
import { llmBuildChatMessages, llmToTranscriptEntry } from '../../../../src/main/models/adapters/llm/llm_shared';
import type { LlmEvent, LlmRequest } from '../../../../src/main/models/adapters/llm/llm_types';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [{
		directory: '/plugins/deepseek',
		plugin: { id: 'deepseek', name: 'DeepSeek' },
		manifest: {
			providerId: 'deepseek',
			providerName: 'DeepSeek',
			models: [{
				id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', type: 'large-language-model',
				authentication: 'api-key', url: 'https://api.deepseek.com', location: 'remote',
				metadata: { protocol: 'chat-completions', reasoningContent: 'roundtrip', promptAttachments: [] },
			}],
		},
	}],
}));

it('replays DeepSeek reasoning_content with the tool call after authorization', async () => {
	const create = jest.fn().mockResolvedValue({
		async *[Symbol.asyncIterator]() {
			yield { choices: [{ delta: { reasoning_content: 'private reasoning' } }] };
			yield {
				choices: [{
					delta: {
						tool_calls: [{ index: 0, id: 'call-1', function: { name: 'lookup', arguments: '{"id":1}' } }],
					},
					finish_reason: 'tool_calls',
				}],
			};
		},
	});
	const model = new LlmModel({
		chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
	});
	const request: LlmRequest = {
		provider: { id: 'deepseek', apiKey: 'key' },
		model: 'deepseek-v4-pro',
		messages: [{ role: 'user', content: 'look this up' }],
		tools: [{
			id: 'lookup', name: 'lookup', description: 'Look up data', schema: { type: 'object' },
			risk: 'low', effect: 'read', timeoutMs: 1_000, maxOutputBytes: 1_000,
			parseInput: (value) => value as Record<string, unknown>, run: () => undefined,
		}],
		maxTokens: 100,
		streaming: true,
	};
	const events: LlmEvent[] = [];
	for await (const event of model.stream(request)) events.push(event);

	expect(events).toContainEqual({
		type: 'model_provider_item', provider: 'deepseek', item: 'private reasoning',
	});
	const assistant = {
		role: 'assistant' as const,
		content: events.filter((event) => event.type === 'model_provider_item').map((event) => ({
			type: 'provider_item', provider: event.provider, item: event.item,
		})),
		toolCalls: [{
			id: 'call-1', name: 'lookup', args: { id: 1 },
			result: { content: 'authorized result' },
		}],
	};
	const replay = llmBuildChatMessages('', llmToTranscriptEntry(assistant), {
		includeReasoningContent: true,
	});
	expect(replay).toEqual([
		{
			role: 'assistant', content: null, reasoning_content: 'private reasoning',
			tool_calls: [{
				id: 'call-1', type: 'function', function: { name: 'lookup', arguments: '{"id":1}' },
			}],
		},
		{ role: 'tool', tool_call_id: 'call-1', content: 'authorized result' },
	]);
});

it('captures reasoning_content in a DeepSeek tool response asked for as a whole', async () => {
	const create = jest.fn().mockResolvedValue((async function* () {
		yield { choices: [{ delta: { reasoning_content: 'batch reasoning' } }] };
		yield {
			choices: [{
				delta: {
					tool_calls: [{ index: 0, id: 'call-2', type: 'function', function: { name: 'lookup', arguments: '{}' } }],
				},
				finish_reason: 'tool_calls',
			}],
		};
	})());
	const model = new LlmModel({
		chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
	});
	const events: LlmEvent[] = [];
	for await (const event of model.stream({
		provider: { id: 'deepseek', apiKey: 'key' },
		model: 'deepseek-v4-pro',
		messages: [{ role: 'user', content: 'look this up' }],
		maxTokens: 100,
		streaming: false,
	})) events.push(event);

	expect(events).toContainEqual({
		type: 'model_provider_item', provider: 'deepseek', item: 'batch reasoning',
	});
});
