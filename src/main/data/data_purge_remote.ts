import { selectedVectorDatabaseConnection } from '../database/vector_connection';
import { readRagManifest, writeRagManifest } from '../agent/knowledge/rag/rag_manifest';
import { getRagConfiguration } from '../agent/knowledge/rag/rag_store';

export async function purgeRemoteRagNamespaces(
	indexName: string,
	generation?: string
): Promise<number> {
	const configuration = getRagConfiguration();
	const connection = selectedVectorDatabaseConnection({
		providerId: configuration.databaseProviderId || undefined,
		databaseId: configuration.databaseId || undefined,
	});
	const manifest = readRagManifest(indexName);
	if (manifest?.mirrorRecipient && (!generation || generation === manifest.activeNamespace))
		writeRagManifest({ ...manifest, mirrorRecipient: undefined });
	return connection.adapter.purge(connection.apiKey, indexName, generation);
}
