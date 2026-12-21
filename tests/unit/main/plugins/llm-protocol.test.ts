import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
		{
			directory: '/plugins/openai',
			manifest: {
				providerId: 'openai',
				providerName: 'OpenAI',
				models: [
					{
						id: 'gpt-5.4-mini',
						name: 'GPT-5.4 Mini',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://api.openai.com/v1',
						location: 'remote',
						metadata: { protocol: 'responses', effort: { path: 'reasoning.effort' }, promptAttachments: [] },
					},
				],
			},
			plugin: { id: 'openai', name: 'OpenAI' },
		},
		{
			directory: '/plugins/inception',
			manifest: {
				providerId: 'inception',
				providerName: 'Inception',
				models: [
					{
						id: 'mercury-3',
						name: 'Mercury 3',
						type: 'large-language-model',
						authentication: 'api-key',
						url: 'https://api.inceptionlabs.ai/v1',
						location: 'remote',
						metadata: { protocol: 'chat-completions', effort: { path: 'reasoning_effort' }, promptAttachments: [] },
					},
				],
			},
			plugin: { id: 'inception', name: 'Inception' },
		},
	],
}));

it.each([true, false])('routes GPT-5.4 Mini and Mercury 3 with streaming=%s', async (streaming) => {
	const responses = jest.fn().mockImplementation(async () => streaming
		? (async function* () { yield { type: 'response.output_text.delta', delta: 'openai answer' }; })()
		: { id: 'resp', status: 'completed',
			output: [{ type: 'message', content: [{ type: 'output_text', text: 'openai answer' }] }],
			usage: { input_tokens: 1, output_tokens: 1 } });
	const completions = jest.fn().mockImplementation(async () => streaming
		? (async function* () { yield { choices: [{ delta: { content: 'mercury answer' }, finish_reason: 'stop' }] }; })()
		: { choices: [{ message: { content: 'mercury answer' }, finish_reason: 'stop' }], usage: {} });
	const model = new LlmModel({
		chatClientFactory: () => ({ responses: { create: responses }, chat: { completions: { create: completions } } }) as never,
	});
	for (const [provider, modelId, answer] of [
		['openai', 'gpt-5.4-mini', 'openai answer'],
		['inception', 'mercury-3', 'mercury answer'],
	] as const) {
		const events = [];
		for await (const event of model.stream({
			provider: { id: provider, apiKey: 'test' }, model: modelId,
			messages: [{ role: 'user', content: 'Hello' }], maxTokens: 100, effort: 'low', streaming,
		})) events.push(event);
		expect(events).toContainEqual({ type: 'model_call_delta', delta: answer });
	}
	expect(responses).toHaveBeenCalledTimes(1);
	expect(responses.mock.calls[0][0]).toEqual(expect.objectContaining({
		model: 'gpt-5.4-mini', stream: streaming, reasoning: { effort: 'low' },
	}));
	expect(completions).toHaveBeenCalledTimes(1);
	expect(completions.mock.calls[0][0]).toEqual(expect.objectContaining({
		model: 'mercury-3', stream: streaming, reasoning_effort: 'low',
	}));
});
