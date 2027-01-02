import type { ModelReasoningEffort } from '../../../../src/shared/agent_types';
import { LlmModel } from '../../../../src/main/models/adapters/llm/llm_model';

jest.mock('../../../../src/main/plugins/plugins_providers', () => {
	const model = (id: string, metadata: Record<string, unknown>) => ({
		id,
		name: id,
		type: 'large-language-model',
		authentication: 'api-key',
		url: 'https://llm.example.com/v1',
		location: 'remote',
		metadata: { protocol: 'chat-completions', promptAttachments: [], ...metadata },
	});
	const effort = (...levels: string[]) => ({ reasoning_effort: { type: 'string', enum: levels } });
	return {
		pluginProviders: () => [
			{ directory: '/plugins/thinker', plugin: { id: 'thinker', name: 'Thinker' }, manifest: { providerId: 'thinker', providerName: 'Thinker', models: [
				model('levels', { inputs: effort('low', 'high') }),
				model('named', { inputs: effort('low', 'high'), effort: { path: 'thinking.level' } }),
				model('plain', { inputs: {} }),
			] } },
		],
	};
});

const sent = async (model: string, effort?: ModelReasoningEffort): Promise<Record<string, unknown>> => {
	const create = jest.fn().mockImplementation(async () =>
		(async function* () {
			yield { choices: [{ delta: { content: 'ok' }, finish_reason: 'stop' }] };
		})()
	);
	const llm = new LlmModel({ chatClientFactory: () => ({ chat: { completions: { create } } }) as never });
	for await (const _event of llm.stream({ provider: { id: 'thinker', apiKey: 'key', baseURL: 'https://llm.example.com/v1' }, model, messages: [{ role: 'user', content: 'hi' }], maxTokens: 100, effort })) void _event;
	return create.mock.calls[0][0];
};

it.each<[ModelReasoningEffort, string]>([['high', 'high'], ['low', 'low'], ['max', 'high'], ['minimal', 'low']])(
	'sends the level %s to a model that only lists its levels as %s, one it takes',
	async (picked, written) => {
		expect((await sent('levels', picked)).reasoning_effort).toBe(written);
	}
);

it('sends no level when none was picked, or to a model that takes none', async () => {
	expect(await sent('levels')).not.toHaveProperty('reasoning_effort');
	expect(await sent('plain', 'high')).not.toHaveProperty('reasoning_effort');
});

it('writes the level the way the model says when it does', async () => {
	const request = await sent('named', 'high');
	expect(request.thinking).toEqual({ level: 'high' });
	expect(request).not.toHaveProperty('reasoning_effort');
});
