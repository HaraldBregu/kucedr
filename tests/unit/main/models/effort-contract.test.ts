import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';

jest.mock('../../../../src/main/plugins/plugins_providers', () => {
	const efforts = { type: 'object', properties: { effort: { type: 'string', enum: ['low', 'medium', 'high', 'xhigh', 'max'] } } };
	const model = (id: string, url: string, metadata: Record<string, unknown>) => ({ id, name: id, type: 'large-language-model', authentication: 'api-key', url, location: 'remote', metadata: { ...metadata, promptAttachments: [] } });
	return {
		pluginProviders: () => [
			{ directory: '/plugins/openai', plugin: { id: 'openai', name: 'OpenAI' }, manifest: { providerId: 'openai', providerName: 'OpenAI', models: [
				model('gpt-6-astra', 'https://api.openai.com/v1', { protocol: 'responses', effort: { path: 'reasoning.effort' }, clampEffort: true, inputs: { reasoning: efforts } }),
			] } },
			{ directory: '/plugins/anthropic', plugin: { id: 'anthropic', name: 'Anthropic' }, manifest: { providerId: 'anthropic', providerName: 'Anthropic', models: [
				model('claude-opus-5-5', 'https://api.anthropic.com', { protocol: 'messages', effort: { path: 'output_config.effort' }, clampEffort: true, inputs: { output_config: efforts } }),
				model('claude-haiku-4-5-20251001', 'https://api.anthropic.com', { protocol: 'messages' }),
			] } },
		],
	};
});

const completed = () => (async function* () {
	yield { type: 'response.completed', response: { id: 'r', output: [], usage: { input_tokens: 1, output_tokens: 0 } } };
})();
const stopped = () => Object.assign((async function* () {
	yield { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 0 } };
	yield { type: 'message_stop' };
})(), { done: async () => undefined });

it.each([true, false])('sends supported effort to OpenAI with streaming=%s', async (streaming) => {
	const create = jest.fn().mockImplementation(async () => completed());
	const model = new LlmModel({ chatClientFactory: () => ({ responses: { create } }) as never });
	for await (const _event of model.stream({ provider: { id: 'openai', apiKey: 'key' }, model: 'gpt-6-astra', messages: [{ role: 'user', content: 'hi' }], maxTokens: 100, effort: 'none', streaming })) { void _event; }
	expect(create.mock.calls[0][0].reasoning.effort).toBe('low');
});

it.each([true, false])('sends supported effort to Anthropic with streaming=%s', async (streaming) => {
	const stream = jest.fn().mockReturnValue(stopped());
	const model = new LlmModel({ messagesClientFactory: () => ({ messages: { stream } }) as never });
	for await (const _event of model.stream({ provider: { id: 'anthropic', apiKey: 'key' }, model: 'claude-opus-5-5', messages: [{ role: 'user', content: 'hi' }], maxTokens: 100, effort: 'max', streaming })) { void _event; }
	expect(stream.mock.calls[0][0].output_config.effort).toBe('max');
});

it('omits automatic effort for a model without documented support', async () => {
	const create = jest.fn().mockReturnValue(stopped());
	const model = new LlmModel({ messagesClientFactory: () => ({ messages: { stream: create } }) as never });
	for await (const _event of model.stream({ provider: { id: 'anthropic', apiKey: 'key' }, model: 'claude-haiku-4-5-20251001', messages: [{ role: 'user', content: 'hi' }], maxTokens: 100, effort: 'high', streaming: false })) { void _event; }
	expect(create.mock.calls[0][0].output_config).toBeUndefined();
});
