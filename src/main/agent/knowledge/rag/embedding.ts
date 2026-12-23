import type { EmbeddingResult } from '../../../../shared/embedding_types';
import { createEmbedding } from '../../../models/embedding';
import { findModel } from '../../../models';
import type { EmbeddingInput, EmbeddingProvider } from './types';
import { phrase } from '../../../phrase';

export class SelectedEmbeddingProvider implements EmbeddingProvider {
	async embed(input: EmbeddingInput, signal?: AbortSignal): Promise<EmbeddingResult> {
		if (!input.providerId.trim() || !input.modelId.trim()) {
			throw new Error(phrase('knowledgeModelFirst'));
		}
		return createEmbedding(input, signal);
	}

	concurrency(providerId: string, modelId: string): number | undefined {
		return findModel(providerId, 'embedding', modelId)?.metadata?.concurrency;
	}
}
