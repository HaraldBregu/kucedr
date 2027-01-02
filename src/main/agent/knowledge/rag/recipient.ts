import { createHash } from 'node:crypto';
import { findModel } from '../../../models';
import { selectedVectorDatabaseConnection } from '../../../database/vector_connection';
import { embeddingEndpoint } from '../../../models/embedding/endpoint';
import type { RagConfiguration } from '../../../../shared/rag_types';
import { phrase } from '../../../phrase';

export function ragRecipient(
	kind: 'embedding' | 'mirror',
	providerId: string,
	modelId: string,
	indexName: string,
	configuration: Pick<RagConfiguration, 'databaseProviderId' | 'databaseId'>
): string {
	if (kind === 'mirror') {
		const connection = selectedVectorDatabaseConnection({
			providerId: configuration.databaseProviderId || undefined,
			databaseId: configuration.databaseId || undefined,
		});
		return createHash('sha256')
			.update(JSON.stringify(connection.adapter.consentRecipient(connection.apiKey, indexName)))
			.digest('hex');
	}
	if (!findModel(providerId, 'embedding', modelId))
		throw new Error(phrase('knowledgeSelectProvider'));
	const { model, url, apiKey } = embeddingEndpoint(providerId, modelId);
	if (model.location === 'local') {
		return createHash('sha256')
			.update(JSON.stringify([providerId, modelId, url]))
			.digest('hex');
	}
	if (!apiKey && model.authentication !== 'none')
		throw new Error(
			phrase('providerKeyModels', { name: model.provider.name })
		);
	return createHash('sha256')
		.update(JSON.stringify([providerId, modelId, url, apiKey]))
		.digest('hex');
}
