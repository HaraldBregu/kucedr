import type { LeftIndex } from '../../../../shared/workspaces_types';
import { isLocalRagDatabase } from '../../../../shared/rag_database';
import { createRagMirror } from './mirror';
import { readRagManifest } from './rag_manifest';
import { getRagConfiguration } from './rag_store';

export async function discardRagMirror(): Promise<LeftIndex | null> {
	const configuration = getRagConfiguration();
	const index = configuration.indexName;
	const manifest = readRagManifest(index);
	if (!manifest) return null;
	const namespace = manifest.activeNamespace;
	if (isLocalRagDatabase(configuration)) return manifest.mirrorRecipient ? { index, namespace } : null;
	try {
		await createRagMirror()?.discard(index, namespace, AbortSignal.timeout(15_000));
		return null;
	} catch (error) {
		console.warn('RAG', `Could not delete the mirrored namespace ${namespace}`, error);
		return { index, namespace };
	}
}
