import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';

jest.mock('../../../../src/main/plugins/plugins_providers', () => ({
	pluginProviders: () => [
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
						metadata: {
							protocol: 'chat-completions',
							effort: { path: 'reasoning_effort' },
							outputTokensField: 'max_completion_tokens',
							promptAttachments: [],
						},
					},
				],
			},
			plugin: { id: 'inception', name: 'Inception' },
		},
	],
}));

it.each([
	[true, 'instant'],
	[false, 'high'],
] as const)(
	'routes Inception text generation through the OpenAI SDK with streaming=%s and effort=%s',
	async (streaming, effort) => {
		const create = jest.fn().mockImplementation(async () =>
			streaming
				? (async function* () {
						yield { choices: [{ delta: { content: 'answer' }, finish_reason: 'stop' }] };
					})()
				: { choices: [{ message: { content: 'answer' }, finish_reason: 'stop' }], usage: {} }
		);
		const factory = jest.fn(() => ({ chat: { completions: { create } } }) as never);
		const model = new LlmModel({ chatClientFactory: factory });
		const events = [];
		for await (const event of model.stream({
			provider: { id: 'inception', apiKey: 'key' },
			model: 'mercury-3',
			effort,
			messages: [{ role: 'user', content: 'hello' }],
			options: { temperature: 0.7 },
			maxTokens: 123,
			streaming,
		}))
			events.push(event);
		expect(factory).toHaveBeenCalledWith({
			apiKey: 'key',
			baseURL: 'https://api.inceptionlabs.ai/v1',
		});
		expect(create.mock.calls[0][0]).toEqual(
			expect.objectContaining({
				model: 'mercury-3',
				messages: [{ role: 'user', content: 'hello' }],
				temperature: 0.7,
				max_completion_tokens: 123,
				reasoning_effort: effort,
				stream: streaming,
			})
		);
		expect(events).toContainEqual({ type: 'model_call_delta', delta: 'answer' });
	}
);
