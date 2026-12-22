import { getRagConfiguration } from './rag_store';
import { readRagManifest } from './rag_manifest';
import { ragVectorStore } from './vector';
import type { VectorChunk, VectorStore } from './types';

export function aroundRag(chunkId: string, span = 2, vectors?: VectorStore): VectorChunk[] {
	const configuration = getRagConfiguration();
	if (!configuration.enabled) throw new Error('Enable Knowledge before reading it.');
	const folders = readRagManifest(configuration.indexName)?.folders;
	if (folders && JSON.stringify(folders) !== JSON.stringify(configuration.folders))
		throw new Error('The source folders changed. Rebuild the Knowledge index before reading it.');
	const store = vectors ?? ragVectorStore();
	try {
		return store.around(configuration.indexName, chunkId, span);
	} finally {
		if (!vectors) store.close();
	}
}
