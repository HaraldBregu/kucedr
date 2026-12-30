import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/xai',
			manifest: {
				providerId: 'xai',
				providerName: 'xAI',
				models: ['grok-4.5', 'grok-4.6', 'grok-4.7'].map((id) => ({
					id,
					name: id,
					type: 'large-language-model',
					authentication: 'api-key',
					url: 'https://api.x.ai/v1',
					location: 'remote',
					metadata: {
						protocol: 'chat-completions',
						unsupportedOptions: ['stop', 'presence_penalty', 'frequency_penalty'],
						effort: { path: 'reasoning_effort' },
						clampEffort: true,
						promptAttachments: [],
						inputs: { reasoning_effort: { type: 'string', enum: ['low', 'medium', 'high', 'xhigh'] } },
					},
				})),
			},
			plugin: { id: 'xai', name: 'xAI' },
		},
	],
}));

const answer = () => (async function* () {
	yield { choices: [{ delta: { content: 'answer' }, finish_reason: 'stop' }] };
})();

it.each([['none', 'low'], ['xhigh', 'xhigh']] as const)(
	'maps Grok 4.6 effort %s to supported value %s',
	async (effort, expected) => {
		const create = jest.fn().mockResolvedValue(answer());
		const model = new LlmModel({
			chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
		});
		for await (const _event of model.stream({
			provider: { id: 'xai', apiKey: 'test' }, model: 'grok-4.6', effort,
			messages: [{ role: 'user', content: 'Hello' }], maxTokens: 100, streaming: false,
		})) { void _event; }
		expect(create.mock.calls[0][0].reasoning_effort).toBe(expected);
	}
);

it.each(['grok-4.5', 'grok-4.6', 'grok-4.7'])(
	'filters previously saved unsupported options for %s',
	async (modelId) => {
		const create = jest.fn().mockResolvedValue(answer());
		const model = new LlmModel({
			chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
		});
		const options = { stop: ['END'], presence_penalty: 1, frequency_penalty: 1, temperature: 0.5 };
		for await (const _event of model.stream({
			provider: { id: 'xai', apiKey: 'test' }, model: modelId, options,
			messages: [{ role: 'user', content: 'Hello' }], maxTokens: 100, streaming: false,
		})) { void _event; }
		expect(create.mock.calls[0][0]).toEqual(expect.objectContaining({ temperature: 0.5 }));
		expect(create.mock.calls[0][0]).not.toHaveProperty('stop');
		expect(create.mock.calls[0][0]).not.toHaveProperty('presence_penalty');
		expect(create.mock.calls[0][0]).not.toHaveProperty('frequency_penalty');
		expect(options.stop).toEqual(['END']);
	}
);

it('preserves custom provider options when no restrictions are declared', async () => {
	const create = jest.fn().mockResolvedValue(answer());
	const model = new LlmModel({
		chatClientFactory: () => ({ chat: { completions: { create } } }) as never,
	});
	for await (const _event of model.stream({
		provider: { id: 'custom', apiKey: 'test', baseURL: 'https://example.com/v1' },
		model: 'custom-model', options: { stop: ['END'], vendor_extension: true },
		messages: [{ role: 'user', content: 'Hello' }], maxTokens: 100, streaming: false,
	})) { void _event; }
	expect(create.mock.calls[0][0]).toEqual(expect.objectContaining({ stop: ['END'], vendor_extension: true }));
});
