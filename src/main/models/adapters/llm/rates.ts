import type { ModelPricing } from '../../../../shared/model_types';
import { getPriceOverride } from '../../../settings_store';
import { metadata } from './metadata';

/** The user's price override when in force on the day of `at`, else the manifest price. */
export function rates(
	providerId: string,
	modelId: string,
	at = new Date()
): { pricing?: ModelPricing; source: 'override' | 'computed' } {
	const override = getPriceOverride(providerId, modelId);
	if (override && (override.from ?? '') <= at.toISOString().slice(0, 10))
		return { pricing: override, source: 'override' };
	return { pricing: metadata(providerId, modelId)?.pricing, source: 'computed' };
}
