import type { RagConfiguration } from '../../../../src/shared/rag_types';
const getProvider = jest.fn();
jest.mock('../../../../src/main/settings_store', () => ({ getProvider }));
const vectorScriptKey = jest.fn();
jest.mock('../../../../src/main/database/vector_keys', () => ({ vectorScriptKey }));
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
						id: 'text-embedding-3-small',
						name: 'Text Embedding 3 Small',
						type: 'embedding-model',
						authentication: 'api-key',
						url: 'https://api.openai.com/v1',
						location: 'remote',
					},
				],
			},
		},
	],
}));
import { authorizeRagDisclosure } from '../../../../src/main/agent/knowledge/rag/disclosure';
import { assertRagConsent } from '../../../../src/main/agent/knowledge/rag/consent';

const model = 'text-embedding-3-small';
let configuration: RagConfiguration;
beforeEach(() => {
	getProvider.mockReturnValue({ apiKey: 'synthetic-embedding-account' });
	vectorScriptKey.mockReturnValue('synthetic-mirror-account');
	configuration = {
		enabled: true,
		indexName: 'knowledge-base',
		databaseId: 'vector-db',
		databaseProviderId: 'script',
		embeddingProviderId: 'openai',
		embeddingModelId: model,
		embeddingConsent: null,
		mirrorConsent: null,
		folders: [],
		scheduleEnabled: false,
		cronExpression: '0 3 * * *',
	};
});

it('leaves missing and legacy consent unapproved during ordinary saves', () => {
	expect(authorizeRagDisclosure(configuration).embeddingConsent).toBeNull();
	configuration.embeddingConsent = { providerId: 'openai', modelId: model };
	const saved = authorizeRagDisclosure(configuration);
	expect(saved.embeddingConsent).toEqual(configuration.embeddingConsent);
	expect(() => assertRagConsent(saved, 'openai', model, 'knowledge-base')).toThrow('Confirm');
});

it('retains valid recipient consent without requiring another owner decision', () => {
	configuration.embeddingConsent = { version: 1, providerId: 'openai', modelId: model };
	configuration.mirrorConsent = { version: 1, indexName: 'knowledge-base' };
	const saved = authorizeRagDisclosure(configuration);
	expect(authorizeRagDisclosure({ ...saved, scheduleEnabled: true })).toMatchObject({
		embeddingConsent: saved.embeddingConsent,
		mirrorConsent: saved.mirrorConsent,
	});
	expect(() => assertRagConsent(saved, 'openai', model, 'knowledge-base', true)).not.toThrow();
	expect(JSON.stringify(saved)).not.toContain('synthetic-');
});

it('requires a selected database before authorizing remote storage', () => {
	configuration.databaseProviderId = '';
	configuration.databaseId = '';
	configuration.mirrorConsent = { version: 1, indexName: 'knowledge-base' };
	expect(() => authorizeRagDisclosure(configuration)).toThrow('Select a vector database');
});

it('requires the user database credential before authorizing remote storage', () => {
	vectorScriptKey.mockReturnValue(undefined);
	configuration.mirrorConsent = { version: 1, indexName: 'knowledge-base' };
	expect(() => authorizeRagDisclosure(configuration)).toThrow('Settings → Scripts → Vector DB');
});

it('directs missing embedding credentials to model provider settings', () => {
	getProvider.mockReturnValue(undefined);
	configuration.embeddingConsent = { version: 1, providerId: 'openai', modelId: model };
	expect(() => authorizeRagDisclosure(configuration)).toThrow(
		'Configure your OpenAI API key in Settings → Providers → Models.'
	);
});

it.each(['embedding', 'mirror'])(
	'does not remint existing consent after the %s account changes',
	(kind) => {
		configuration.embeddingConsent = { version: 1, providerId: 'openai', modelId: model };
		configuration.mirrorConsent = { version: 1, indexName: 'knowledge-base' };
		const saved = authorizeRagDisclosure(configuration);
		if (kind === 'embedding') getProvider.mockReturnValue({ apiKey: 'changed-account' });
		else vectorScriptKey.mockReturnValue('changed-account');
		const changed = authorizeRagDisclosure(saved);
		expect(changed).toEqual(saved);
		expect(() => assertRagConsent(changed, 'openai', model, 'knowledge-base', true)).toThrow(
			'Confirm'
		);
	}
);
