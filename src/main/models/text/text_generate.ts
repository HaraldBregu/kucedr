import { LlmModel } from '../adapters/llm';
import type { TextRequest } from '../../../shared/text_types';
import { getResolvedProvider } from '../../settings_store';
import { getModelId, getProviderId } from '../selection';
import { modelOutputLimit } from '../../agent/runner/run_model_output_limit';
import { liveModelLimits } from '../live';
import { findModel } from '../../models';
import { phrase } from '../../phrase';

const llmModel = new LlmModel();

export async function generateText(request: TextRequest): Promise<string> {
	const prompt = request.prompt?.trim();
	if (!prompt) throw new Error(phrase('promptRequired'));

	const providerId = request.providerId?.trim() || getProviderId('text');
	if (!providerId) throw new Error(phrase('textProviderMissing'));

	const modelId = request.modelId?.trim() || getModelId('text');
	if (!modelId) throw new Error(phrase('textModelMissing'));

	const provider = getResolvedProvider(providerId);
	if (!provider) throw new Error(phrase('providerNotConfigured', { providerId }));

	const maxTokens = request.maxTokens ?? modelOutputLimit(providerId, modelId, {}, findModel(providerId, 'llm', modelId) ? undefined : (await liveModelLimits(providerId, modelId))?.maxOutputTokens);
	const response = await llmModel.generate({
		provider,
		model: modelId,
		effort: request.effort,
		messages: [{ role: 'user', content: prompt }],
		maxTokens,
	});
	return response.content;
}
