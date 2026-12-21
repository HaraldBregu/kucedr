import { RAG_INDEX_NAME_MAX } from '../../../../shared/rag_types';

const INDEX_NAME_PATTERN = new RegExp(`^[a-z0-9](?:[a-z0-9-]{0,${RAG_INDEX_NAME_MAX - 2}}[a-z0-9])?$`);

export function normalizeRagIndexName(value: string): string {
	const indexName = value.trim();
	if (!INDEX_NAME_PATTERN.test(indexName)) {
		throw new Error(
			`Knowledge index name must be 1-${RAG_INDEX_NAME_MAX} lowercase letters, numbers, or hyphens, and must start and end with a letter or number.`
		);
	}
	return indexName;
}
