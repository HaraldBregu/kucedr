import { InferenceClient } from '@huggingface/inference';
import type { EmbeddingAdapter, EmbeddingProviderSpec } from './embedding_types';

export function createFeatureExtractionAdapter(spec: EmbeddingProviderSpec): EmbeddingAdapter {
	const client = new InferenceClient(spec.apiKey);

	return {
		async embed(request) {
			const output = await client.featureExtraction(
				{ model: spec.model, provider: 'auto', inputs: request.texts },
				{ signal: request.signal }
			);
			if (
				output.length !== request.texts.length ||
				!output.every((row) => Array.isArray(row) && row.every((value) => typeof value === 'number'))
			) {
				throw new Error(`${spec.name} returned embeddings in an unexpected shape.`);
			}
			return output as number[][];
		},
	};
}
