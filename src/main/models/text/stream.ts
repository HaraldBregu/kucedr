import { LlmModel } from '../adapters/llm';
import { cut } from '../adapters/llm/cut';
import type { TextRequest } from '../../../shared/text_types';
import { getResolvedProvider } from '../../settings_store';
import { modelOutputLimit } from '../../agent/runner/run_model_output_limit';
import { liveModelLimits } from '../live';
import { findModel } from '../../models';
import { phrase } from '../../phrase';

export async function streamText(request: TextRequest, signal: AbortSignal, onDelta: (delta: string) => void): Promise<{ stopReason?: string }> {
	const prompt = request.prompt?.trim();
	if (!prompt) throw new Error(phrase('promptRequired'));
	const providerId = request.providerId?.trim();
	const modelId = request.modelId?.trim();
	if (!providerId || !modelId) throw new Error(phrase('textModelMissing'));
	const provider = getResolvedProvider(providerId);
	if (!provider) throw new Error(phrase('providerNotConfigured', { providerId }));
	const maxTokens = request.maxTokens ?? modelOutputLimit(providerId, modelId, {}, findModel(providerId, 'llm', modelId) ? undefined : (await liveModelLimits(providerId, modelId))?.maxOutputTokens);
	let stopReason: string | undefined;
	for await (const event of new LlmModel().stream({ provider, model: modelId, effort: request.effort, messages: [{ role: 'user', content: prompt }], maxTokens, signal, streaming: true })) {
		if (event.type === 'model_call_delta') onDelta(event.delta);
		if (event.type === 'model_call_end') stopReason = event.stopReason;
	}
	if (stopReason === 'cut') throw cut();
	return { stopReason };
}
