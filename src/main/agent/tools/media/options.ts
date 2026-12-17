import type { z } from 'zod';
import type { ModelCapability } from '../../../../shared/model_types';
import { findModel, providerModels } from '../../../models';
import { getModelId, getProviderId, type MediaModelKind } from '../../../models/selection';
import { modelOption } from './option';

const EXCLUDED_INPUTS = new Set(['n', 'response_format']);

export function modelOptions(
	kind: MediaModelKind,
	capability: ModelCapability
): { model?: string; providerId?: string; modelId?: string; shape: Record<string, z.ZodType>; defaults?: Record<string, unknown> } {
	const providerId = getProviderId(kind);
	if (!providerId) return { shape: {} };
	const modelId = getModelId(kind) ?? providerModels(providerId, capability)[0]?.id;
	const model = modelId ? findModel(providerId, capability, modelId) : undefined;
	const selected = { providerId, ...(modelId ? { modelId } : {}) };
	if (model?.metadata?.documentationStatus !== 'verified') return { ...selected, shape: {} };
	const shape: Record<string, z.ZodType> = {};
	const defaults: Record<string, unknown> = {};
	for (const [key, input] of Object.entries(model.metadata.inputs)) {
		const option = EXCLUDED_INPUTS.has(key) ? undefined : modelOption(input);
		if (option) shape[key] = option.optional();
		if (input.default !== undefined) defaults[key] = input.default;
	}
	return { ...selected, model: model.name, shape, defaults };
}
