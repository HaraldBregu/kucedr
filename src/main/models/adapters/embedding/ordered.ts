import { phrase } from '../../../phrase';

export function orderedEmbeddings(payload: unknown, count: number, provider: string): number[][] {
	const data = (payload as { data?: unknown } | null)?.data;
	if (!Array.isArray(data) || data.length !== count) {
		throw new Error(phrase('embeddingMalformed', { provider }));
	}
	const embeddings: number[][] = new Array(count);
	for (const item of data) {
		const index = item?.index;
		if (
			!Number.isInteger(index) ||
			index < 0 ||
			index >= count ||
			embeddings[index] !== undefined ||
			!Array.isArray(item?.embedding)
		) {
			throw new Error(phrase('embeddingIndexes', { provider }));
		}
		embeddings[index] = item.embedding;
	}
	return embeddings;
}
