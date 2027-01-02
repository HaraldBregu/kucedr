import type { RagConfiguration } from '../../../../shared/rag_types';
import { readRagManifest, writeRagManifest } from './rag_manifest';
import { ragRecipient } from './recipient';
import { ragService } from './service';
import type { RagManifest } from './types';

export function adoptRagManifest(configuration: RagConfiguration): RagManifest | undefined {
	let manifest: RagManifest | undefined;
	try {
		manifest = readRagManifest(configuration.indexName);
		if (!manifest?.embeddingRecipient) return manifest;
		const { providerId, modelId, indexName, embeddingRecipient } = manifest;
		const service = ragService(providerId, modelId);
		if (
			embeddingRecipient === service ||
			embeddingRecipient !==
				ragRecipient('embedding', providerId, modelId, indexName, configuration)
		)
			return manifest;
		const adopted = { ...manifest, embeddingRecipient: service, seed: embeddingRecipient };
		writeRagManifest(adopted);
		return adopted;
	} catch {
		return manifest;
	}
}
