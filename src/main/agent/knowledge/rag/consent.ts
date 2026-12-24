import type { RagConfiguration } from '../../../../shared/rag_types';
import { ragRecipient } from './recipient';
import { isLocalRagDatabase } from '../../../../shared/rag_database';
import { phrase } from '../../../phrase';

export function assertRagConsent(
	configuration: RagConfiguration,
	providerId: string,
	modelId: string,
	indexName: string,
	mirror = false
): void {
	const consent = configuration.embeddingConsent;
	if (
		consent?.version !== 1 ||
		consent.providerId !== providerId ||
		consent.modelId !== modelId ||
		consent.recipient !== ragRecipient('embedding', providerId, modelId, indexName, configuration)
	)
		throw new Error(
			phrase('knowledgeConsentEmbedding')
		);
	if (mirror && !isLocalRagDatabase(configuration)) {
		const accepted = configuration.mirrorConsent;
		if (
			accepted?.version !== 1 ||
			accepted.indexName !== indexName ||
			accepted.recipient !== ragRecipient('mirror', providerId, modelId, indexName, configuration)
		)
			throw new Error(
				phrase('knowledgeConsentStorage')
			);
	}
}
