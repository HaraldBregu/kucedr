import { readdirSync } from 'node:fs';
import { ragLocation } from './rag_location';
import { purgeRagManifest } from './rag_manifest_purge';
import type { VectorStore } from './types';

// A store holds one index. What it was called before a rename still has the text of its documents, and no page shows it.
export function dropRenamedIndexes(store: Pick<VectorStore, 'purge'>, indexName: string): void {
	for (const file of readdirSync(ragLocation())) {
		const name = /^index-([a-z0-9-]*[a-z0-9])\.json$/.exec(file)?.[1];
		if (!name || name === indexName) continue;
		store.purge(name);
		purgeRagManifest(name);
	}
}
