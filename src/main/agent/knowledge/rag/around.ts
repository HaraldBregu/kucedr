import { getRagConfiguration } from './rag_store';
import { readRagManifest } from './rag_manifest';
import { ragVectorStore } from './vector';
import type { VectorChunk, VectorStore } from './types';
import { phrase } from '../../../phrase';

export function aroundRag(chunkId: string, span = 2, vectors?: VectorStore): VectorChunk[] {
	const configuration = getRagConfiguration();
	if (!configuration.enabled) throw new Error(phrase('knowledgeEnableRead'));
	const folders = readRagManifest(configuration.indexName)?.folders;
	if (folders && JSON.stringify(folders) !== JSON.stringify(configuration.folders))
		throw new Error(phrase('knowledgeFoldersChanged'));
	const store = vectors ?? ragVectorStore();
	try {
		return store.around(configuration.indexName, chunkId, span);
	} finally {
		if (!vectors) store.close();
	}
}
